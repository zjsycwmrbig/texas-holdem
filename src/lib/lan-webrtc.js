// Adapted from ai-games-template & drink-game.
// Supports custom self-hosted WSS MQTT broker, Trickle-ICE WebRTC P2P,
// automatic fallback to ECDH+AES-GCM end-to-end encrypted WSS relay (never plaintext),
// exponential backoff signal reconnection, and heartbeat/visibility resilience.
import { LocalSignal } from './local-signal.js'

export const DEFAULT_BROKER_URL = "wss://broker.emqx.io:8084/mqtt";

const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.miwifi.com:3478" },
    { urls: "stun:stun.qq.com:3478" },
    { urls: "stun:stun.cloudflare.com:3478" },
  ],
};

const RECONNECT_DELAYS = [1000, 2000, 3000, 5000, 8000, 10000];
const HEARTBEAT_INTERVAL = 4000;
const HEARTBEAT_TIMEOUT = 24000;
const HAS_SUBTLE = Boolean(globalThis.crypto?.subtle);

const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToB64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function b64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function generateEcdhPair() {
  if (!HAS_SUBTLE) return null;
  const pair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    false,
    ["deriveKey"]
  );
  const rawPub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { privateKey: pair.privateKey, pubB64: bytesToB64(rawPub) };
}

async function deriveAesKey(privateKey, remotePubB64) {
  const remoteRaw = b64ToBytes(remotePubB64);
  const remotePub = await crypto.subtle.importKey(
    "raw",
    remoteRaw,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    []
  );
  return crypto.subtle.deriveKey(
    { name: "ECDH", public: remotePub },
    privateKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptJson(aesKey, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const pt = enc.encode(JSON.stringify(obj));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, aesKey, pt));
  return { iv: bytesToB64(iv), ct: bytesToB64(ct) };
}

async function decryptJson(aesKey, ivB64, ctB64) {
  const iv = b64ToBytes(ivB64);
  const ct = b64ToBytes(ctB64);
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, aesKey, ct);
  return JSON.parse(dec.decode(pt));
}

function encodeVarInt(n) {
  const out = [];
  do {
    let b = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) b |= 0x80;
    out.push(b);
  } while (n > 0);
  return out;
}

function encodeUtf8Str(str) {
  const bytes = enc.encode(str);
  return [(bytes.length >> 8) & 0xff, bytes.length & 0xff, ...bytes];
}

function buildMqttConnect(clientId) {
  const vh = [...encodeUtf8Str("MQTT"), 4, 0x02, 0x00, 60];
  const pl = encodeUtf8Str(clientId);
  const rem = vh.length + pl.length;
  return new Uint8Array([0x10, ...encodeVarInt(rem), ...vh, ...pl]);
}

function buildMqttSubscribe(packetId, topic) {
  const vh = [(packetId >> 8) & 0xff, packetId & 0xff];
  const pl = [...encodeUtf8Str(topic), 0x00];
  const rem = vh.length + pl.length;
  return new Uint8Array([0x82, ...encodeVarInt(rem), ...vh, ...pl]);
}

function buildMqttPublish(topic, text) {
  const vh = encodeUtf8Str(topic);
  const pl = Array.from(enc.encode(text));
  const rem = vh.length + pl.length;
  return new Uint8Array([0x30, ...encodeVarInt(rem), ...vh, ...pl]);
}

const MQTT_PINGREQ = new Uint8Array([0xc0, 0x00]);

function concatBytes(a, b) {
  if (!a.length) return b;
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function consumeMqttPackets(buf) {
  const msgs = [];
  let offset = 0;
  while (offset < buf.length) {
    const start = offset;
    const type = buf[offset] >> 4;
    const flags = buf[offset] & 0x0f;
    offset += 1;

    let mult = 1;
    let remLen = 0;
    let b = 0;
    let completeHeader = false;
    while (offset < buf.length) {
      b = buf[offset++];
      remLen += (b & 0x7f) * mult;
      mult *= 128;
      if ((b & 0x80) === 0) {
        completeHeader = true;
        break;
      }
    }
    if (!completeHeader || offset + remLen > buf.length) {
      return { msgs, rest: buf.subarray(start) };
    }

    const end = offset + remLen;
    if (type === 3) {
      const tLen = (buf[offset] << 8) | buf[offset + 1];
      let p = offset + 2;
      const topic = dec.decode(buf.subarray(p, p + tLen));
      p += tLen;
      if ((flags & 0x06) !== 0) p += 2;
      const payload = dec.decode(buf.subarray(p, end));
      msgs.push({ type, topic, payload });
    } else {
      msgs.push({ type });
    }
    offset = end;
  }
  return { msgs, rest: new Uint8Array(0) };
}

class MiniMqttClient {
  constructor(url, clientId, onJsonMessage, onClose) {
    this.url = url;
    this.clientId = clientId;
    this.onJsonMessage = onJsonMessage;
    this.onClose = onClose;
    this.ws = null;
    this.ready = false;
    this.pingTimer = null;
    this.closed = false;
    this._rxBuf = new Uint8Array(0);
  }

  connectAndSubscribe(topic) {
    return new Promise((resolve, reject) => {
      let ws;
      try {
        ws = new WebSocket(this.url, "mqtt");
      } catch (err) {
        reject(err);
        return;
      }
      this.ws = ws;
      ws.binaryType = "arraybuffer";
      let settled = false;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            ws.close();
          } catch {
            // ignore
          }
          reject(new Error(`信令服务器连接超时 (${this.url})`));
        }
      }, 7000);

      ws.onopen = () => {
        ws.send(buildMqttConnect(this.clientId));
      };

      ws.onmessage = (ev) => {
        const chunk = new Uint8Array(ev.data);
        this._rxBuf = concatBytes(this._rxBuf, chunk);
        const { msgs, rest } = consumeMqttPackets(this._rxBuf);
        this._rxBuf = rest;

        for (const pkt of msgs) {
          if (pkt.type === 2) {
            ws.send(buildMqttSubscribe(1, topic));
          } else if (pkt.type === 9) {
            if (!settled) {
              settled = true;
              clearTimeout(timer);
              this.ws = ws;
              this.ready = true;
              this.pingTimer = setInterval(() => {
                if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                  this.ws.send(MQTT_PINGREQ);
                }
              }, 25000);
              resolve();
            }
          } else if (pkt.type === 3) {
            try {
              this.onJsonMessage(JSON.parse(pkt.payload));
            } catch {
              // ignore non-JSON
            }
          }
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`无法连接信令服务器 (${this.url})`));
        }
      };

      ws.onclose = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(new Error(`信令连接意外关闭 (${this.url})`));
          return;
        }
        this.ready = false;
        clearInterval(this.pingTimer);
        if (!this.closed && this.onClose) this.onClose();
      };
    });
  }

  publish(topic, obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    this.ws.send(buildMqttPublish(topic, JSON.stringify(obj)));
    return true;
  }

  close() {
    this.closed = true;
    this.ready = false;
    clearInterval(this.pingTimer);
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}

export function normalizeBrokerUrl(input) {
  const raw = String(input || "").trim();
  if (!raw) return DEFAULT_BROKER_URL;

  let url = raw;
  if (!/^wss?:\/\//i.test(url)) {
    const isHttpsPage =
      typeof location !== "undefined" && location.protocol === "https:";
    const proto = isHttpsPage ? "wss://" : "ws://";
    const hasPath = url.includes("/");
    const hasPort = /:\d+($|\/)/.test(url);
    url = `${proto}${url}${hasPort ? "" : ":8084"}${hasPath ? "" : "/mqtt"}`;
  }

  if (
    typeof location !== "undefined" &&
    location.protocol === "https:" &&
    url.startsWith("ws://")
  ) {
    throw new Error(
      "当前页面为 HTTPS，浏览器禁止直连明文 ws:// 内网 IP；请改用 wss:// 或通过局域网 HTTP 打开游戏"
    );
  }
  return url;
}

function generateShortCode(length = 4) {
  const digits = "0123456789";
  const buf = new Uint32Array(length);
  crypto.getRandomValues(buf);
  let code = "";
  for (let i = 0; i < length; i++) {
    code += digits[buf[i] % 10];
  }
  return code;
}

function sanitizeNamespace(repoId) {
  if (repoId && typeof repoId === "string") {
    return repoId.replace(/[^a-zA-Z0-9_-]/g, "_");
  }
  const host = (
    (typeof location !== "undefined" && location.hostname) ||
    "local"
  ).replace(/[^a-zA-Z0-9_-]/g, "_");
  const seg = (
    (typeof location !== "undefined" &&
      location.pathname.split("/").filter(Boolean)[0]) ||
    "game"
  ).replace(/[^a-zA-Z0-9_-]/g, "_");
  return `${host}_${seg}`;
}

export class LanPeer {
  constructor({
    repoId = "",
    maxPlayers = 2,
    maxPeers = null,
    maxCodeLength = 4,
    brokerUrl = DEFAULT_BROKER_URL,
    localSignal = null,
    forceRelay = false,
    signalClass = null,
    onMessage,
    onStatus,
    onPeerJoin,
    onPeerLeave,
    onDiagnostics,
  } = {}) {
    this.namespace = sanitizeNamespace(repoId);
    this.maxPlayers = Math.max(2, Number(maxPlayers) || 2);
    this.maxPeers = Math.max(this.maxPlayers - 1, Number(maxPeers) || this.maxPlayers - 1);
    this.maxCodeLength = Math.max(1, Number(maxCodeLength) || 4);
    this.brokerUrl = normalizeBrokerUrl(brokerUrl);
    this.localSignal = localSignal;
    this.forceRelay = Boolean(forceRelay) && !localSignal;
    this.Signal = signalClass || (localSignal ? LocalSignal : MiniMqttClient);
    this.allowRelay = !localSignal;

    this.onMessage = onMessage || (() => {});
    this.onStatus = onStatus || (() => {});
    this.onPeerJoin = onPeerJoin || (() => {});
    this.onPeerLeave = onPeerLeave || (() => {});
    this.onDiagnostics = onDiagnostics || (() => {});

    this.clientId = `ag_${Math.random().toString(36).slice(2, 10)}`;
    this.role = "none"; // "host" | "guest"
    this.roomCode = "";
    this.topic = "";
    this.stage = "idle";
    this.rttMs = null;

    this.peers = new Map();
    this.hostId = null;

    this.mqtt = null;
    this._joinTimer = null;
    this._heartbeatTimer = null;
    this._reconnectTimer = null;
    this._reconnectAttempt = 0;
    this._reconnectingSignal = false;
    this._closing = false;
    this._anyConnected = false;

    this._keyPair = null;
    this._pubB64 = null;

    this._onOnline = () => this._handleWake();
    this._onVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        this._handleWake();
      }
    };
    this._envBound = false;
  }

  _bindEnvEvents() {
    if (this._envBound) return;
    this._envBound = true;
    if (typeof window !== "undefined" && window.addEventListener) {
      window.addEventListener("online", this._onOnline);
    }
    if (typeof document !== "undefined" && document.addEventListener) {
      document.addEventListener("visibilitychange", this._onVisibility);
    }
  }

  _unbindEnvEvents() {
    if (!this._envBound) return;
    this._envBound = false;
    if (typeof window !== "undefined" && window.removeEventListener) {
      window.removeEventListener("online", this._onOnline);
    }
    if (typeof document !== "undefined" && document.removeEventListener) {
      document.removeEventListener("visibilitychange", this._onVisibility);
    }
  }

  _handleWake() {
    if (this._closing || !this.topic) return;
    if (this._reconnectingSignal) {
      clearTimeout(this._reconnectTimer);
      this._attemptSignalReconnect();
    } else if (this.mqtt?.ready) {
      this.pingNow();
    }
  }

  pingNow() {
    const now = Date.now();
    for (const slot of this.peers.values()) {
      if (!slot.connected) continue;
      this._sendRawToSlot(slot, { __lan: "ping", ts: now });
    }
  }

  get transport() {
    for (const slot of this.peers.values()) {
      if (slot.connected) return slot.transport;
    }
    return "none";
  }

  getPeerCount() {
    let count = 0;
    for (const slot of this.peers.values()) {
      if (slot.connected) count += 1;
    }
    return count;
  }

  getPeerIds() {
    return Array.from(this.peers.values())
      .filter((s) => s.connected)
      .map((s) => s.id);
  }

  getConnectionInfo() {
    return {
      role: this.role,
      roomCode: this.roomCode,
      stage: this.stage,
      transport: this.transport,
      rttMs: this.rttMs,
      peerCount: this.getPeerCount(),
      maxPlayers: this.maxPlayers,
      brokerUrl: this.brokerUrl,
      encrypted: HAS_SUBTLE,
      reconnecting: this._reconnectingSignal,
    };
  }

  _emitDiag(stage, note = "") {
    if (stage) this.stage = stage;
    this.onDiagnostics({
      ...this.getConnectionInfo(),
      note,
    });
  }

  normalizeCode(raw) {
    const cleaned = String(raw || "")
      .trim()
      .toUpperCase();
    const re = new RegExp(`^[A-Z0-9]{1,${this.maxCodeLength}}$`);
    if (!re.test(cleaned)) {
      throw new Error(`房间密钥需为 1–${this.maxCodeLength} 位数字或字母`);
    }
    return cleaned;
  }

  async _ensureLocalKey() {
    if (!HAS_SUBTLE || this._keyPair) return;
    this._keyPair = await generateEcdhPair();
    this._pubB64 = this._keyPair?.pubB64 || null;
  }

  async _ensurePeerKey(slot, remotePubB64) {
    if (!HAS_SUBTLE || !this._keyPair || !remotePubB64) return slot.aesKey;
    if (slot.aesKey && slot.remotePub === remotePubB64) return slot.aesKey;
    slot.remotePub = remotePubB64;
    slot.aesKeyPromise = deriveAesKey(this._keyPair.privateKey, remotePubB64)
      .then((key) => {
        slot.aesKey = key;
        return key;
      })
      .catch(() => null);
    return slot.aesKeyPromise;
  }

  _signalMeta(base) {
    return this._pubB64 ? { ...base, pub: this._pubB64 } : base;
  }

  _createSignalClient() {
    return new this.Signal(
      this.localSignal || this.brokerUrl,
      this.clientId,
      (msg) => this._onSignal(msg),
      () => this._handleSignalDisconnect()
    );
  }

  _startJoinProbe() {
    clearInterval(this._joinTimer);
    let attempts = 0;
    const sendJoin = () => {
      if (this._closing || this.hostId) {
        clearInterval(this._joinTimer);
        return;
      }
      attempts += 1;
      this.mqtt?.publish(
        this.topic,
        this._signalMeta({ kind: "join", from: this.clientId })
      );
      if (attempts >= 8) {
        clearInterval(this._joinTimer);
        if (!this.hostId) {
          this._emitDiag("timeout", `未找到房间 ${this.roomCode} 的房主`);
          this.onStatus("timeout");
        }
      }
    };
    sendJoin();
    this._joinTimer = setInterval(sendJoin, 1200);
  }

  async createRoom(customCode = "", customBrokerUrl = "") {
    this.close();
    this._closing = false;
    if (customBrokerUrl) {
      this.brokerUrl = normalizeBrokerUrl(customBrokerUrl);
    }
    this.role = "host";
    this.roomCode = customCode
      ? this.normalizeCode(customCode)
      : generateShortCode(Math.min(4, this.maxCodeLength));
    this.topic = `aigame/v1/${this.namespace}/${this.roomCode}/signal`;

    this.onStatus("connecting");
    this._emitDiag("connecting-broker", `正在连接信令 ${this.brokerUrl}`);

    await this._ensureLocalKey();
    this.mqtt = this._createSignalClient();
    await this.mqtt.connectAndSubscribe(this.topic);
    if (!this.mqtt?.ready) throw Error("连接已关闭");
    this._bindEnvEvents();
    this._startHeartbeat();
    this.onStatus("waiting");
    this._emitDiag("waiting-peer", `房间 ${this.roomCode} 已就绪，等待玩家加入`);
    return this.roomCode;
  }

  async joinRoom(rawCode, customBrokerUrl = "") {
    this.close();
    this._closing = false;
    this.clientId = `ag_${Math.random().toString(36).slice(2, 10)}`;
    if (customBrokerUrl) {
      this.brokerUrl = normalizeBrokerUrl(customBrokerUrl);
    }
    this.role = "guest";
    this.roomCode = this.normalizeCode(rawCode);
    this.topic = `aigame/v1/${this.namespace}/${this.roomCode}/signal`;

    this.onStatus("connecting");
    this._emitDiag("connecting-broker", `正在连接信令 ${this.brokerUrl}`);

    await this._ensureLocalKey();
    this.mqtt = this._createSignalClient();
    await this.mqtt.connectAndSubscribe(this.topic);
    if (!this.mqtt?.ready) throw Error("连接已关闭");
    this._bindEnvEvents();
    this._startHeartbeat();
    this.onStatus("waiting");
    this._emitDiag("searching-host", `正在探测房间 ${this.roomCode} 的房主...`);
    this._startJoinProbe();
    return this.roomCode;
  }

  _createPeerSlot(peerId) {
    const slot = {
      id: peerId,
      pc: null,
      dc: null,
      transport: "none",
      connected: false,
      lastSeen: Date.now(),
      rttMs: null,
      connectTimer: null,
      fallbackTimer: null,
      pendingIce: [],
      remoteDescSet: false,
      remotePub: null,
      aesKey: null,
      aesKeyPromise: null,
      txChain: Promise.resolve(),
      rxChain: Promise.resolve(),
    };
    this.peers.set(peerId, slot);
    return slot;
  }

  _canFallbackToRelay(slot) {
    return this.allowRelay && Boolean(this.mqtt?.ready) && (!HAS_SUBTLE || Boolean(slot.aesKey));
  }

  _switchSlotToRelay(slot, note, notifyPeer = false) {
    if (this.peers.get(slot.id) !== slot) return false;
    if (!this._canFallbackToRelay(slot)) return false;
    clearTimeout(slot.connectTimer);
    clearTimeout(slot.fallbackTimer);
    slot.transport = "relay";
    if (notifyPeer && this.mqtt?.ready) {
      this.mqtt.publish(
        this.topic,
        this._signalMeta({ kind: "use-relay", from: this.clientId, to: slot.id })
      );
    }
    this._markSlotConnected(slot, note);
    return true;
  }

  _initRtcForSlot(slot) {
    if (typeof RTCPeerConnection === "undefined") {
      return false;
    }
    const pc = new RTCPeerConnection(this.localSignal ? { iceServers: [] } : ICE_CONFIG);
    slot.pc = pc;

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.mqtt?.ready) {
        this.mqtt.publish(this.topic, {
          kind: "ice",
          from: this.clientId,
          to: slot.id,
          candidate: ev.candidate,
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (
        slot.transport === "webrtc" &&
        (pc.connectionState === "failed" || pc.connectionState === "closed")
      ) {
        if (!this._switchSlotToRelay(slot, "P2P 中断，已自动切换 WSS 加密中继", true)) {
          this._removePeer(slot.id);
        }
      }
    };
    return true;
  }

  _bindDataChannel(slot, channel) {
    slot.dc = channel;
    channel.onopen = () => {
      if (!this.peers.has(slot.id)) return;
      clearTimeout(slot.connectTimer);
      clearTimeout(slot.fallbackTimer);
      slot.transport = "webrtc";
      slot.lastSeen = Date.now();
      this._markSlotConnected(slot, "局域网 P2P 直连已建立");
    };
    channel.onclose = () => {
      if (slot.transport === "webrtc") {
        if (!this._switchSlotToRelay(slot, "P2P 通道关闭，自动回退加密中继", true)) {
          this._removePeer(slot.id);
        }
      }
    };
    channel.onmessage = (ev) => {
      let data = ev.data;
      try {
        data = JSON.parse(ev.data);
      } catch {
        // raw string
      }
      this._handleIncomingData(slot, data);
    };
  }

  _markSlotConnected(slot, note) {
    const wasConnected = slot.connected;
    slot.connected = true;
    slot.lastSeen = Date.now();
    this._emitDiag("connected", note);

    if (!wasConnected) {
      this.onPeerJoin(slot.id, this.getConnectionInfo());
      if (!this._anyConnected) {
        this._anyConnected = true;
        this.onStatus("connected");
      }
    }
  }

  dropPeer(peerId) {
    const slot = this.peers.get(peerId);
    if (!slot) return;
    clearTimeout(slot.connectTimer);
    clearTimeout(slot.fallbackTimer);
    try {
      slot.dc?.close();
    } catch {
      // ignore
    }
    try {
      slot.pc?.close();
    } catch {
      // ignore
    }
    this.peers.delete(peerId);
  }

  _removePeer(peerId) {
    const slot = this.peers.get(peerId);
    if (!slot) return;
    clearTimeout(slot.connectTimer);
    clearTimeout(slot.fallbackTimer);
    if (slot.dc) {
      try {
        slot.dc.close();
      } catch {
        // ignore
      }
    }
    if (slot.pc) {
      try {
        slot.pc.close();
      } catch {
        // ignore
      }
    }
    const wasConnected = slot.connected;
    this.peers.delete(peerId);
    if (this.hostId === peerId) this.hostId = null;

    if (wasConnected) {
      this.onPeerLeave(peerId, this.getConnectionInfo());
      if (this.getPeerCount() === 0 && this._anyConnected) {
        this._anyConnected = false;
        this.rttMs = null;
        this._emitDiag("disconnected", "对手已断开连接");
        this.onStatus("disconnected");
      }
    }
  }

  _handleIncomingData(slot, data) {
    if (this.peers.get(slot.id) !== slot) return;
    slot.lastSeen = Date.now();
    if (data?.__lan === "bye") return this._removePeer(slot.id);
    if (data && typeof data === "object" && data.__lan) {
      if (data.__lan === "ping") {
        this._sendRawToSlot(slot, { __lan: "pong", ts: data.ts });
      } else if (data.__lan === "pong" && typeof data.ts === "number") {
        const rtt = Math.max(1, Math.round(Date.now() - data.ts));
        slot.rttMs = rtt;
        this.rttMs = rtt;
        this._emitDiag(null, "");
      }
      return;
    }
    this.onMessage(data, slot.id);
  }

  _sendRawToSlot(slot, obj) {
    if (!slot) return false;
    if (slot.transport === "webrtc" && slot.dc && slot.dc.readyState === "open") {
      try {
        slot.dc.send(JSON.stringify(obj));
        return true;
      } catch {
        if (!this._canFallbackToRelay(slot)) return false;
        slot.transport = "relay";
      }
    }
    if (slot.transport === "relay" && this.allowRelay && this.mqtt?.ready) {
      if (!HAS_SUBTLE) {
        return this.mqtt.publish(this.topic, {
          kind: "app",
          from: this.clientId,
          to: slot.id,
          payload: obj,
        });
      }
      if (!slot.aesKey && !slot.aesKeyPromise) return false;
      slot.txChain = slot.txChain
        .then(async () => {
          if (this.peers.get(slot.id) !== slot || !this.mqtt?.ready) return;
          const key = slot.aesKey || (await slot.aesKeyPromise);
          if (!key || this.peers.get(slot.id) !== slot || !this.mqtt?.ready) return;
          const { iv, ct } = await encryptJson(key, obj);
          this.mqtt.publish(this.topic, {
            kind: "app",
            from: this.clientId,
            to: slot.id,
            enc: 1,
            iv,
            ct,
          });
        })
        .catch(() => {});
      return true;
    }
    return false;
  }

  _startHeartbeat() {
    clearInterval(this._heartbeatTimer);
    this._heartbeatTimer = setInterval(() => {
      const now = Date.now();
      for (const slot of Array.from(this.peers.values())) {
        if (!slot.connected) continue;
        if (now - slot.lastSeen > HEARTBEAT_TIMEOUT) {
          this._removePeer(slot.id);
          continue;
        }
        this._sendRawToSlot(slot, { __lan: "ping", ts: now });
      }
    }, HEARTBEAT_INTERVAL);
  }

  _handleSignalDisconnect() {
    if (this._closing || !this.topic) return;
    if (this._reconnectingSignal) return;
    this._reconnectingSignal = true;
    this._reconnectAttempt = 0;
    this._emitDiag("reconnecting-broker", "信令中断，正在自动重连…");
    this.onStatus("reconnecting");
    this._scheduleSignalReconnect();
  }

  _scheduleSignalReconnect() {
    clearTimeout(this._reconnectTimer);
    if (this._closing || !this.topic) return;
    if (this._reconnectAttempt >= RECONNECT_DELAYS.length) {
      this._reconnectingSignal = false;
      for (const slot of Array.from(this.peers.values())) {
        if (!slot.connected || slot.transport !== "webrtc") this._removePeer(slot.id);
      }
      this._emitDiag("signal-lost", "信令服务器重连失败");
      this.onStatus("signal-lost");
      return;
    }
    const delay = RECONNECT_DELAYS[this._reconnectAttempt++];
    this._reconnectTimer = setTimeout(() => this._attemptSignalReconnect(), delay);
  }

  async _attemptSignalReconnect() {
    if (this._closing || !this.topic) return;
    try {
      const client = this._createSignalClient();
      await client.connectAndSubscribe(this.topic);
      if (this._closing) {
        client.close();
        return;
      }
      this.mqtt = client;
      this._reconnectingSignal = false;
      this._reconnectAttempt = 0;
      const now = Date.now();
      for (const slot of this.peers.values()) {
        if (slot.connected && slot.transport === "relay") {
          slot.lastSeen = now;
          this._sendRawToSlot(slot, { __lan: "ping", ts: now });
        }
      }
      if (this.role === "guest" && this.getPeerCount() === 0 && !this.hostId) {
        this._startJoinProbe();
      }
      this._emitDiag(this.getPeerCount() ? "connected" : "waiting-peer", "信令通道已重连");
      this.onStatus("reconnected");
    } catch {
      if (!this._closing) this._scheduleSignalReconnect();
    }
  }

  async _flushPendingIce(slot) {
    if (!slot.pc || !slot.remoteDescSet) return;
    while (slot.pendingIce.length) {
      const cand = slot.pendingIce.shift();
      try {
        await slot.pc.addIceCandidate(cand);
      } catch {
        // ignore stale ICE candidate
      }
    }
  }

  async _onSignal(msg) {
    if (!msg || typeof msg.from !== "string" || msg.from === this.clientId) return;
    if (msg.to && msg.to !== this.clientId) return;

    if (msg.kind === "bye") {
      this._removePeer(msg.from);
      return;
    }

    if (msg.kind === "app") {
      if (!this.allowRelay) return;
      const slot = this.peers.get(msg.from);
      if (!slot) return;
      slot.rxChain = slot.rxChain
        .then(async () => {
          if (this.peers.get(msg.from) !== slot) return;
          let payload;
          if (msg.enc === 1) {
            const key = slot.aesKey || (await slot.aesKeyPromise);
            if (!key) return;
            payload = await decryptJson(key, msg.iv, msg.ct);
          } else if (!HAS_SUBTLE && msg.payload !== undefined) {
            payload = msg.payload;
          } else {
            // Never accept unencrypted application payloads when SubtleCrypto is active.
            return;
          }
          if (!slot.connected) {
            slot.transport = "relay";
            this._markSlotConnected(slot, "WSS 加密中继已建立");
          }
          this._handleIncomingData(slot, payload);
        })
        .catch(() => {
          // ignore tampered/undecryptable relay frames
        });
      return;
    }

    if (msg.kind === "unavailable" && this.role === "guest" && !this.getPeerCount()) {
      this.onStatus("unavailable");
      return;
    }

    if (msg.kind === "ice") {
      const slot = this.peers.get(msg.from);
      if (!slot || !slot.pc || !msg.candidate) return;
      if (slot.remoteDescSet) {
        try {
          await slot.pc.addIceCandidate(msg.candidate);
        } catch {
          // ignore
        }
      } else {
        slot.pendingIce.push(msg.candidate);
      }
      return;
    }

    // ---- HOST SIGNALING ----
    if (this.role === "host") {
      if (msg.kind === "join") {
        const existing = this.peers.get(msg.from);
        if (existing) {
          if (msg.pub) await this._ensurePeerKey(existing, msg.pub);
          if (this.forceRelay && this.allowRelay) {
            this.mqtt?.publish(
              this.topic,
              this._signalMeta({ kind: "use-relay", from: this.clientId, to: existing.id })
            );
          }
          return;
        }

        if (this.peers.size >= this.maxPeers) {
          this.mqtt?.publish(this.topic, {
            kind: "room-full",
            from: this.clientId,
            to: msg.from,
          });
          return;
        }

        const slot = this._createPeerSlot(msg.from);
        if (msg.pub) await this._ensurePeerKey(slot, msg.pub);

        if (this.forceRelay && this.allowRelay) {
          slot.transport = "relay";
          this.mqtt?.publish(
            this.topic,
            this._signalMeta({ kind: "use-relay", from: this.clientId, to: slot.id })
          );
          this._markSlotConnected(
            slot,
            HAS_SUBTLE ? "跨网模式：已通过 WSS 加密中继连接" : "跨网模式：已通过 WSS 中继连接"
          );
          return;
        }

        this._emitDiag("negotiating", "发现玩家加入，正在建立 P2P 通道…");

        const unavailable = () => {
          if (slot.connected || !this.peers.has(slot.id)) return;
          if (this._switchSlotToRelay(slot, "直连受限，已自动切换 WSS 加密中继", true)) return;
          this.mqtt?.publish(this.topic, { kind: "unavailable", from: this.clientId, to: slot.id });
          this._removePeer(slot.id);
        };

        if (!this._initRtcForSlot(slot)) return unavailable();

        slot.connectTimer = setTimeout(unavailable, this.allowRelay ? 3500 : 10000);
        try {
          this._bindDataChannel(slot, slot.pc.createDataChannel("aigame-lan"));
          const offer = await slot.pc.createOffer();
          await slot.pc.setLocalDescription(offer);
          this.mqtt?.publish(
            this.topic,
            this._signalMeta({
              kind: "offer",
              from: this.clientId,
              to: slot.id,
              sdp: slot.pc.localDescription,
            })
          );
        } catch {
          unavailable();
        }
      } else if (msg.kind === "answer") {
        const slot = this.peers.get(msg.from);
        if (!slot || !slot.pc) return;
        try {
          await slot.pc.setRemoteDescription(msg.sdp);
          slot.remoteDescSet = true;
          await this._flushPendingIce(slot);
        } catch {
          // timer will handle fallback or cleanup
        }
      } else if (msg.kind === "relay-ack" && this.allowRelay) {
        const slot = this.peers.get(msg.from);
        if (!slot) return;
        if (msg.pub) await this._ensurePeerKey(slot, msg.pub);
        if (!slot.connected) {
          slot.transport = "relay";
          this._markSlotConnected(
            slot,
            HAS_SUBTLE ? "WSS 加密中继已确认" : "WSS 中继已确认"
          );
        }
      }
      return;
    }

    // ---- GUEST SIGNALING ----
    if (msg.kind === "room-full" && !this.hostId) {
      clearInterval(this._joinTimer);
      this._emitDiag("room-full", "房间已满");
      this.onStatus("room-full");
      this.close();
      return;
    }

    if (msg.kind === "offer") {
      if (this.hostId && this.hostId !== msg.from) return;
      clearInterval(this._joinTimer);
      this.hostId = msg.from;
      const slot = this.peers.get(msg.from) || this._createPeerSlot(msg.from);
      if (msg.pub) await this._ensurePeerKey(slot, msg.pub);
      this._emitDiag("negotiating", "已连接房主，正在协商 P2P 通道…");

      if (!this._initRtcForSlot(slot)) {
        if (this.allowRelay) {
          slot.transport = "relay";
          this.mqtt?.publish(
            this.topic,
            this._signalMeta({ kind: "relay-ack", from: this.clientId, to: slot.id })
          );
          this._markSlotConnected(
            slot,
            HAS_SUBTLE ? "已通过 WSS 加密中继连接" : "已通过 WSS 中继连接"
          );
        } else {
          this.onStatus("unavailable");
        }
        return;
      }

      try {
        slot.pc.ondatachannel = (ev) => this._bindDataChannel(slot, ev.channel);
        await slot.pc.setRemoteDescription(msg.sdp);
        slot.remoteDescSet = true;
        await this._flushPendingIce(slot);

        const answer = await slot.pc.createAnswer();
        await slot.pc.setLocalDescription(answer);
        this.mqtt?.publish(this.topic, {
          kind: "answer",
          from: this.clientId,
          to: slot.id,
          sdp: slot.pc.localDescription,
        });
      } catch {
        if (!this.allowRelay) this.onStatus("unavailable");
      }
      return;
    }

    if (msg.kind === "use-relay" && this.allowRelay) {
      if (this.hostId && this.hostId !== msg.from) return;
      clearInterval(this._joinTimer);
      this.hostId = msg.from;
      const slot = this.peers.get(msg.from) || this._createPeerSlot(msg.from);
      clearTimeout(slot.connectTimer);
      clearTimeout(slot.fallbackTimer);
      if (msg.pub) await this._ensurePeerKey(slot, msg.pub);
      slot.transport = "relay";
      this.mqtt?.publish(
        this.topic,
        this._signalMeta({ kind: "relay-ack", from: this.clientId, to: slot.id })
      );
      this._markSlotConnected(
        slot,
        HAS_SUBTLE ? "已通过 WSS 加密中继连接房主" : "已通过 WSS 中继连接房主"
      );
    }
  }

  sendTo(peerId, payload) {
    const slot = this.peers.get(peerId);
    if (!slot || !slot.connected) return false;
    return this._sendRawToSlot(slot, payload);
  }

  broadcast(payload, excludePeerId = null) {
    let sent = 0;
    for (const slot of this.peers.values()) {
      if (!slot.connected || slot.id === excludePeerId) continue;
      if (this._sendRawToSlot(slot, payload)) sent += 1;
    }
    return sent > 0;
  }

  send(payload) {
    return this.broadcast(payload);
  }

  close() {
    this._closing = true;
    this._reconnectingSignal = false;
    clearInterval(this._joinTimer);
    clearInterval(this._heartbeatTimer);
    clearTimeout(this._reconnectTimer);
    this._unbindEnvEvents();
    this.broadcast({ __lan: "bye" });
    if (this.mqtt?.ready) {
      for (const slot of this.peers.values()) {
        this.mqtt.publish(this.topic, {
          kind: "bye",
          from: this.clientId,
          to: slot.id,
        });
      }
    }
    for (const slot of this.peers.values()) {
      clearTimeout(slot.connectTimer);
      clearTimeout(slot.fallbackTimer);
      try {
        slot.dc?.close();
      } catch {
        // ignore
      }
      try {
        setTimeout(() => slot.pc?.close(), 250);
      } catch {
        // ignore
      }
    }
    this.peers.clear();
    if (this.mqtt) {
      this.mqtt.close();
      this.mqtt = null;
    }
    this.hostId = null;
    this.rttMs = null;
    this._anyConnected = false;
    this.stage = "idle";
  }
}
