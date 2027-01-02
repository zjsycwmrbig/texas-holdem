import { LanPeer } from './lib/lan-webrtc.js'
import { view, validMove, normalizeBreaker, chipSettings } from './poker.js'
import { pickRandomName, validTemplate } from './names.js'

export const nickname = (s) =>
  typeof s === 'string'
    ? s
        .trim()
        .replace(/[\p{C}]/gu, '')
        .slice(0, 10)
    : ''
export const turn = (g) => g.number + '-' + g.history.length

export function acceptAction(g, id, data) {
  return (
    !g.result &&
    g.players[g.actor].id === id &&
    g.players[g.actor].kind === 'human' &&
    data?.turn === turn(g) &&
    validMove(g, data.move)
  )
}

export function teamTotals(players) {
  return [0, 1].map((team) => players.filter((p) => p.team === team).reduce((sum, p) => sum + p.net, 0))
}

const GUEST_RECONNECT_DELAYS = [2000, 3000, 5000, 7000, 10000]

export class Room {
  constructor({
    repoId,
    localSignal,
    brokerUrl,
    forceRelay = false,
    signalClass = null,
    uid = '',
    name,
    avatarKey = '',
    nameTemplate = 'normal',
    autoName = false,
    code,
    graceMs = 20000,
    turnGraceMs = 12000,
    update,
    error,
    action,
    replace,
    status,
    notice,
  }) {
    this.host = !code
    this.code = code
    this.name = name
    this.avatarKey = typeof avatarKey === 'string' ? avatarKey.trim().slice(0, 16) : ''
    this.nameTemplate = validTemplate(nameTemplate)
    this.autoName = !!autoName
    this.brokerUrl = brokerUrl || ''
    this.forceRelay = !!forceRelay
    this.graceMs = graceMs
    this.turnGraceMs = turnGraceMs
    this.update = update
    this.error = error
    this.action = action
    this.replace = replace
    this.status = status || (() => {})
    this.notice = notice || (() => {})
    this.roster = []
    this.tracker = false
    this.burn = true
    this.continuous = false
    this.setChipRules({})
    this.rev = 0
    this.lastRev = 0
    this.peerMap = new Map() // peerId -> uid
    this.uidPeer = new Map() // uid -> peerId
    this.graceTimers = new Map() // uid -> timer
    this.joinedOnce = false
    this.reconnecting = false
    this.hostClosed = false
    this._guestReconnectAttempt = 0
    this._guestReconnectTimer = null
    this.peer = new LanPeer({
      repoId,
      localSignal,
      brokerUrl: brokerUrl || undefined,
      forceRelay: this.forceRelay,
      signalClass,
      maxPlayers: 6,
      maxPeers: 12,
      onDiagnostics: (info) => {
        this.diag = {
          transport: info.transport || 'none',
          rttMs: info.rttMs ?? null,
          note: info.note || this.diag?.note || '',
          brokerUrl: info.brokerUrl || this.peer.brokerUrl,
          encrypted: !!info.encrypted,
          reconnecting: !!info.reconnecting || this.reconnecting,
        }
        this.status(this.diag)
      },
      onPeerJoin: (peerId) => {
        if (this.closed || this.host) return
        clearTimeout(this._guestReconnectTimer)
        this._guestReconnectAttempt = 0
        this.reconnecting = false
        this.lastRev = 0
        this.peer.sendTo(peerId, {
          type: 'hello',
          uid: this.uid,
          name: this.name,
          avatarKey: this.avatarKey,
          nameTemplate: this.nameTemplate,
          autoName: this.autoName,
        })
        this.status(this.diag)
      },
      onPeerLeave: (peerId) => this.leave(peerId),
      onMessage: (data, peerId) => this.receive(data, peerId),
      onStatus: (status) => {
        if (this.closed) return
        if (status === 'reconnecting') {
          this.diag = { ...this.diag, reconnecting: true, note: '信令中断，正在自动重连…' }
          this.status(this.diag)
          return
        }
        if (status === 'reconnected') {
          this.diag = { ...this.diag, reconnecting: this.reconnecting, note: '信令通道已重连' }
          this.status(this.diag)
          if (this.host) {
            if (this.game || this.roster.length > 1) this.sync()
          } else if (this.peer.getPeerCount() > 0) {
            this.requestSync()
          } else if (this.joinedOnce && !this.hostClosed) {
            this.retryNow()
          }
          return
        }
        if (status === 'signal-lost' && this.peer.getPeerCount()) return
        if (!this.host && this.joinedOnce && !this.hostClosed && ['timeout', 'disconnected', 'signal-lost'].includes(status)) {
          this._scheduleGuestReconnect()
          return
        }
        const reason = {
          timeout: '未找到房主，请检查房间码与 WSS 设置',
          'room-full': '房间已满',
          'signal-lost': '房间信令已断开，请重新连接',
          unavailable: '无法建立直连或中继通道，请检查网络或开启跨网秒连',
        }[status]
        if (reason && (!this.host || status === 'signal-lost')) this.fail(reason)
      },
    })
    this.uid = typeof uid === 'string' && uid.trim() ? uid.trim().slice(0, 40) : this.peer.clientId
    this.id = this.uid
    this.diag = {
      transport: 'none',
      rttMs: null,
      note: '',
      brokerUrl: this.peer.brokerUrl,
      encrypted: true,
      reconnecting: false,
    }
    if (this.host) {
      this.roster.push({
        id: this.id,
        kind: 'human',
        name,
        avatar: 0,
        avatarKey: this.avatarKey,
        team: 0,
        online: true,
      })
    }
  }

  async connect() {
    this.timer = setTimeout(() => {
      if (!this.closed && !this.joinedOnce) this.fail('连接房间超时，请检查网络与 WSS 设置')
    }, 22000)
    try {
      if (this.host) {
        this.code = await this.peer.createRoom()
        clearTimeout(this.timer)
        this.joinedOnce = true
        this.update()
      } else {
        await this.peer.joinRoom(this.code)
      }
    } catch (err) {
      this.fail(err?.message || '连接房间服务失败，请检查网络')
    }
  }

  _scheduleGuestReconnect() {
    if (this.closed || this.host || this.hostClosed || !this.joinedOnce) return
    if (this._guestReconnectTimer && this.reconnecting) return
    if (!this.reconnecting) {
      this.reconnecting = true
      this._guestReconnectAttempt = 0
      this.diag = { ...this.diag, reconnecting: true, note: '与房主连接中断，正在自动重连…' }
      this.status(this.diag)
    }
    if (this._guestReconnectAttempt >= GUEST_RECONNECT_DELAYS.length) {
      this.reconnecting = false
      this.fail('与房主断开且重连失败，已离开房间')
      return
    }
    const delay = GUEST_RECONNECT_DELAYS[this._guestReconnectAttempt++]
    clearTimeout(this._guestReconnectTimer)
    this._guestReconnectTimer = setTimeout(() => this._attemptGuestReconnect(), delay)
  }

  async _attemptGuestReconnect() {
    if (this.closed || this.host || this.hostClosed) return
    if (this.peer.getPeerCount() > 0) {
      this.reconnecting = false
      this._guestReconnectAttempt = 0
      return
    }
    try {
      this.diag = { ...this.diag, reconnecting: true, note: `正在重连房主 (${this._guestReconnectAttempt}/${GUEST_RECONNECT_DELAYS.length})…` }
      this.status(this.diag)
      await this.peer.joinRoom(this.code)
    } catch {
      if (!this.closed) this._scheduleGuestReconnect()
    }
  }

  retryNow() {
    if (this.closed || this.host || this.hostClosed || !this.joinedOnce) return
    clearTimeout(this._guestReconnectTimer)
    this._guestReconnectTimer = null
    this.reconnecting = true
    this._attemptGuestReconnect()
  }

  requestSync() {
    if (this.closed || this.host || !this.peer.hostId) return false
    return this.peer.sendTo(this.peer.hostId, { type: 'sync-req' })
  }

  updateProfile({ name, avatarKey, team, targetIndex } = {}) {
    if (this.closed || this.game) return false
    const cleanName = typeof name === 'string' ? nickname(name) : ''
    const hasAvatar = typeof avatarKey === 'string'
    const cleanAvatar = hasAvatar ? avatarKey.trim().slice(0, 16) : undefined
    const validTeam = team === 0 || team === 1 ? team : undefined

    if (this.host) {
      const idx = Number.isInteger(targetIndex) ? targetIndex : 0
      const member = this.roster[idx]
      if (!member) return false
      if (cleanName) member.name = cleanName
      if (hasAvatar) member.avatarKey = cleanAvatar
      if (validTeam !== undefined) member.team = validTeam
      if (idx === 0) {
        if (cleanName) this.name = cleanName
        if (hasAvatar) this.avatarKey = cleanAvatar
      }
      this.sync()
      return true
    }

    if (cleanName) {
      this.name = cleanName
      this.autoName = false
    }
    if (hasAvatar) this.avatarKey = cleanAvatar
    if (!this.peer.hostId) return false
    return this.peer.sendTo(this.peer.hostId, {
      type: 'profile',
      ...(cleanName ? { name: cleanName } : {}),
      ...(hasAvatar ? { avatarKey: cleanAvatar } : {}),
      ...(validTeam !== undefined ? { team: validTeam } : {}),
    })
  }

  receive(data, peerId) {
    if (this.closed || !data) return
    if (!this.host) {
      if (peerId !== this.peer.hostId) return
      if (data.type === 'host-closed') {
        this.hostClosed = true
        return this.fail('房主已解散房间')
      }
      if (data.type === 'deny') return this.fail('房主已开局或座位已满')
      if (data.type === 'lobby' && !this.game && Array.isArray(data.roster)) {
        if (typeof data.rev === 'number' && data.rev < this.lastRev) return
        if (typeof data.rev === 'number') this.lastRev = data.rev
        clearTimeout(this.timer)
        clearTimeout(this._guestReconnectTimer)
        this.joinedOnce = true
        this.reconnecting = false
        this.roster = data.roster
        this.teams = data.teams
        this.tracker = data.tracker === true
        this.burn = data.burn !== false
        this.continuous = data.continuous === true
        this.setChipRules(data.chipRules || {})
        const mine = data.roster.find((p) => p.id === this.id)
        if (mine) {
          this.name = mine.name
          this.avatarKey = mine.avatarKey || ''
        }
        this.update()
      }
      if (data.type === 'state' && data.game?.players?.some((p) => p.id === this.id)) {
        if (typeof data.rev === 'number' && data.rev < this.lastRev) return
        if (typeof data.rev === 'number') this.lastRev = data.rev
        clearTimeout(this.timer)
        clearTimeout(this._guestReconnectTimer)
        this.joinedOnce = true
        this.reconnecting = false
        this.game = data.game
        this.update()
      }
      return
    }

    // ---- HOST ----
    if (data.type === 'hello') {
      const playerUid =
        typeof data.uid === 'string' && data.uid.trim() ? data.uid.trim().slice(0, 40) : peerId
      if (this.game) {
        const seatIdx = this.game.players.findIndex((p) => p.id === playerUid)
        const rosterEntry = this.roster.find((r) => r.id === playerUid)
        const p = seatIdx >= 0 ? this.game.players[seatIdx] : null
        const reclaimable = p && (rosterEntry?.kind === 'human' || p.kind === 'human' || p.autoPilot)
        if (!reclaimable) {
          this.peer.sendTo(peerId, { type: 'deny' })
          setTimeout(() => this.peer.dropPeer?.(peerId), 300)
          return
        }
        const timer = this.graceTimers.get(playerUid)
        if (timer) {
          clearTimeout(timer)
          this.graceTimers.delete(playerUid)
        }
        const oldPeer = this.uidPeer.get(playerUid)
        if (oldPeer && oldPeer !== peerId) {
          this.peerMap.delete(oldPeer)
          this.peer.dropPeer?.(oldPeer)
        }
        this.uidPeer.set(playerUid, peerId)
        this.peerMap.set(peerId, playerUid)
        p.kind = 'human'
        p.online = true
        p.autoPilot = false
        if (rosterEntry) rosterEntry.online = true
        this.sync()
        this.notice(p.name + ' 已重新连回牌桌')
        this.update()
        return
      }

      const existing = this.roster.find((p) => p.id === playerUid)
      if (existing) {
        const oldPeer = this.uidPeer.get(playerUid)
        if (oldPeer && oldPeer !== peerId) {
          this.peerMap.delete(oldPeer)
          this.peer.dropPeer?.(oldPeer)
        }
        this.uidPeer.set(playerUid, peerId)
        this.peerMap.set(peerId, playerUid)
        existing.online = true
        if (nickname(data.name)) existing.name = nickname(data.name)
        if (typeof data.avatarKey === 'string') existing.avatarKey = data.avatarKey.trim().slice(0, 16)
        this.sync()
        return
      }
      if (this.roster.length >= 6) {
        this.peer.sendTo(peerId, { type: 'deny' })
        setTimeout(() => this.peer.dropPeer?.(peerId), 300)
        return
      }
      this.uidPeer.set(playerUid, peerId)
      this.peerMap.set(peerId, playerUid)
      const taken = this.roster.map((p) => p.name)
      let guestName = nickname(data.name) || '好友'
      if (taken.includes(guestName) && (data.autoName || guestName === '玩家' || guestName === '好友')) {
        guestName = pickRandomName(validTemplate(data.nameTemplate || this.nameTemplate), taken)
      }
      const redCount = this.roster.filter((p) => (p.team ?? 0) === 0).length
      const blueCount = this.roster.length - redCount
      this.roster.push({
        id: playerUid,
        kind: 'human',
        name: guestName,
        avatar: this.freeAvatar(),
        avatarKey: typeof data.avatarKey === 'string' ? data.avatarKey.trim().slice(0, 16) : '',
        team: redCount <= blueCount ? 0 : 1,
        online: true,
      })
      this.sync()
      return
    }

    if (data.type === 'profile' && !this.game) {
      const uid = this.peerMap.get(peerId) || peerId
      const member = this.roster.find((p) => p.id === uid)
      if (!member) return
      const cleanName = nickname(data.name)
      if (cleanName) member.name = cleanName
      if (typeof data.avatarKey === 'string') member.avatarKey = data.avatarKey.trim().slice(0, 16)
      if (data.team === 0 || data.team === 1) member.team = data.team
      this.sync()
      return
    }

    if (data.type === 'sync-req') {
      if (this.game) this.sendState(peerId)
      else this.peer.sendTo(peerId, this.lobbyState())
      return
    }

    if (data.type === 'act' && this.game) {
      const uid = this.peerMap.get(peerId) || peerId
      if (acceptAction(this.game, uid, data)) this.action(data.move)
      else this.sendState(peerId)
    }
  }

  freeAvatar() {
    return [1, 2, 3, 4, 5].find((n) => !this.roster.some((p) => p.avatar === n))
  }

  leave(peerId) {
    if (this.closed) return
    if (!this.host) {
      if (this.hostClosed || !this.joinedOnce) return this.fail('已与房主断开连接')
      this._scheduleGuestReconnect()
      return
    }
    const uid = this.peerMap.get(peerId) || peerId
    // Ignore stale disconnect from an old connection if player already reconnected.
    if (this.uidPeer.get(uid) && this.uidPeer.get(uid) !== peerId) {
      this.peerMap.delete(peerId)
      return
    }
    this.peerMap.delete(peerId)
    this.uidPeer.delete(uid)

    if (!this.game) {
      const index = this.roster.findIndex((p) => p.id === uid)
      if (index < 0) return
      this.roster.splice(index, 1)
      this.sync()
      return
    }

    const index = this.game.players.findIndex((p) => p.id === uid)
    if (index < 0) return
    const p = this.game.players[index]
    const rosterEntry = this.roster.find((r) => r.id === uid)
    p.online = false
    if (rosterEntry) rosterEntry.online = false
    this.sync()
    this.notice(p.name + ' 暂时掉线，等待重连…')

    const prevTimer = this.graceTimers.get(uid)
    if (prevTimer) clearTimeout(prevTimer)
    const delay = this.game.actor === index ? this.turnGraceMs : this.graceMs
    const timer = setTimeout(() => {
      this.graceTimers.delete(uid)
      if (this.closed || !this.game) return
      const cur = this.game.players[index]
      if (!cur || cur.online !== false) return
      cur.autoPilot = true
      this.replace(index)
    }, delay)
    this.graceTimers.set(uid, timer)
  }

  setChipRules({ buyIn, buyInMode, bb, breaker, autoBlind, preset, maxLossPct, maxWinPct }) {
    const hasLossPct = typeof maxLossPct === 'number' && Number.isFinite(maxLossPct) && maxLossPct >= 0
    const hasWinPct = typeof maxWinPct === 'number' && Number.isFinite(maxWinPct) && maxWinPct >= 0
    this.chipRules = {
      buyIn: Number.isFinite(buyIn) ? buyIn : 2000,
      buyInMode: buyInMode === 'total' ? 'total' : 'each',
      bb: Number.isFinite(bb) ? bb : 20,
      breaker: normalizeBreaker(breaker),
      ...(autoBlind ? { autoBlind: true } : {}),
      ...(['lose100', 'soft', 'guard', 'aa'].includes(preset) ? { preset } : {}),
      ...(hasLossPct ? { maxLossPct } : {}),
      ...(hasWinPct ? { maxWinPct } : {}),
    }
  }

  lobbyState() {
    const { bb, breaker } = chipSettings(this.roster.length, this.chipRules)
    Object.assign(this.chipRules, { bb, breaker })
    return {
      type: 'lobby', rev: this.rev, roster: this.roster, teams: this.teams,
      tracker: this.tracker, burn: this.burn, continuous: this.continuous,
      chipRules: this.chipRules,
    }
  }

  sync({ refresh = true } = {}) {
    if (!this.host || this.closed) return
    this.rev += 1
    if (this.game) {
      for (const peerId of this.peer.getPeerIds()) this.sendState(peerId)
    } else {
      this.peer.broadcast(this.lobbyState())
      if (refresh) this.update()
    }
  }

  sendState(peerId) {
    const uid = this.peerMap.get(peerId) || peerId
    const seat = this.game.players.findIndex((p) => p.id === uid && p.kind === 'human')
    if (seat >= 0) this.peer.sendTo(peerId, { type: 'state', rev: this.rev, game: view(this.game, seat) })
  }

  submit(move) {
    return this.peer.sendTo(this.peer.hostId, { type: 'act', turn: turn(this.game), move })
  }

  fail(message) {
    if (this.closed) return
    this.close(false)
    this.error(message)
  }

  close(intentional = false) {
    if (this.closed) return
    if (this.host && intentional) {
      this.peer.broadcast({ type: 'host-closed' })
    }
    this.closed = true
    this.reconnecting = false
    clearTimeout(this.timer)
    clearTimeout(this._guestReconnectTimer)
    for (const timer of this.graceTimers.values()) clearTimeout(timer)
    this.graceTimers.clear()
    this.peer.close()
  }
}
