import test from 'node:test'
import assert from 'node:assert/strict'
import { acceptAction, teamTotals, turn, Room } from '../src/room.js'
import { deal, act } from '../src/poker.js'
import { LanPeer, DEFAULT_BROKER_URL, normalizeBrokerUrl } from '../src/lib/lan-webrtc.js'

test('room actions require the correct peer, hand and turn', () => {
  const g = deal(
    [0, 1, 2, 3].map((id) => ({ id, kind: 'human', team: id % 2 })),
    { teams: true }
  )
  const packet = { turn: turn(g), move: { type: 'call' } }
  assert.ok(!acceptAction(g, 1, packet))
  assert.ok(acceptAction(g, 3, packet))
  act(g, 3, packet.move)
  assert.ok(!acceptAction(g, 0, packet))
  while (!g.result) act(g, g.actor, { type: 'fold' })
  assert.deepEqual(teamTotals(g.players), [-20, 20])
})

test('room sends each peer a personalized snapshot and denies a late arrival', async () => {
  const room = new Room({ repoId: 'test/poker', update() {}, name: 'Host' })
  const sent = new Map()
  room.peer.sendTo = (id, message) => sent.set(id, JSON.parse(JSON.stringify(message)))
  room.peer.getPeerIds = () => ['guest1', 'guest2', 'late']
  for (const id of ['guest1', 'guest2']) room.receive({ type: 'hello', name: id }, id)
  room.game = deal(room.roster)
  room.receive({ type: 'hello', name: 'late' }, 'late')
  room.sync()
  assert.equal(sent.get('late').type, 'deny')
  for (const id of ['guest1', 'guest2']) {
    const state = sent.get(id).game
    assert.equal('cards' in state, false)
    assert.deepEqual(
      state.players.flatMap((p) => p.hole),
      room.game.players.find((p) => p.id === id).hole
    )
    for (const p of state.players) assert.equal(p.hole.length, p.id === id ? 2 : 0)
  }
  room.close()
})

test('normalizeBrokerUrl handles default, bare host, custom path, and blocks ws:// on HTTPS', () => {
  assert.equal(normalizeBrokerUrl(''), DEFAULT_BROKER_URL)
  assert.equal(normalizeBrokerUrl('wss://self.example.com/mqtt'), 'wss://self.example.com/mqtt')
  const prevLocation = globalThis.location
  try {
    Object.defineProperty(globalThis, 'location', {
      configurable: true,
      value: { protocol: 'https:', hostname: 'zjsycwmrbig.github.io', pathname: '/texas-holdem/' },
    })
    assert.equal(normalizeBrokerUrl('mqtt.example.com'), 'wss://mqtt.example.com:8084/mqtt')
    assert.equal(normalizeBrokerUrl('mqtt.example.com:9443/ws'), 'wss://mqtt.example.com:9443/ws')
    assert.throws(() => normalizeBrokerUrl('ws://192.168.1.5:8083/mqtt'), /HTTPS/)
  } finally {
    if (prevLocation === undefined) delete globalThis.location
    else Object.defineProperty(globalThis, 'location', { configurable: true, value: prevLocation })
  }
})

test('LanPeer E2EE relay encrypts private hole cards on the wire', async () => {
  const bus = new Map() // topic -> Set<MockSignal>
  const wireMessages = []
  class MockSignal {
    constructor(url, id, onMsg, onClose) {
      this.id = id
      this.onMsg = onMsg
      this.onClose = onClose
      this.ready = false
      this.topic = ''
    }
    async connectAndSubscribe(topic) {
      this.topic = topic
      this.ready = true
      if (!bus.has(topic)) bus.set(topic, new Set())
      bus.get(topic).add(this)
    }
    publish(topic, obj) {
      if (!this.ready) return false
      wireMessages.push(JSON.parse(JSON.stringify(obj)))
      const peers = bus.get(topic) || new Set()
      for (const peer of peers) {
        queueMicrotask(() => peer.ready && peer.onMsg(obj))
      }
      return true
    }
    close() {
      this.ready = false
      bus.get(this.topic)?.delete(this)
    }
  }

  let received = null
  const host = new LanPeer({
    repoId: 'test/e2ee',
    maxPlayers: 4,
    forceRelay: true,
    signalClass: MockSignal,
  })
  const guest = new LanPeer({
    repoId: 'test/e2ee',
    maxPlayers: 4,
    forceRelay: true,
    signalClass: MockSignal,
    onMessage: (msg) => {
      received = msg
    },
  })

  try {
    const code = await host.createRoom('4827')
    await guest.joinRoom(code)
    await new Promise((r) => setTimeout(r, 80))

    assert.equal(host.getPeerCount(), 1)
    assert.equal(guest.getPeerCount(), 1)
    assert.equal(host.transport, 'relay')

    const secret = { type: 'state', hole: ['As', 'Qs'] }
    assert.equal(host.sendTo(guest.clientId, secret), true)
    await new Promise((r) => setTimeout(r, 80))

    const appFrames = wireMessages.filter((m) => m.kind === 'app')
    assert.ok(appFrames.length >= 1, 'relay should transmit encrypted app frame')
    for (const frame of appFrames) {
      assert.equal(frame.enc, 1)
      const raw = JSON.stringify(frame)
      assert.ok(!raw.includes('"As"') && !raw.includes('"Qs"'), 'hole cards must never appear in plaintext')
    }
    assert.deepEqual(received, secret)
  } finally {
    host.close()
    guest.close()
  }
})

test('grace period and mid-game reconnect reclaim seat after AI autopilot while denying strangers', async () => {
  const notices = []
  let replacedIdx = -1
  const sent = new Map()
  const room = new Room({
    repoId: 'test/reconnect',
    name: 'Host',
    graceMs: 30,
    turnGraceMs: 30,
    update() {},
    error() {},
    action() {},
    notice: (m) => notices.push(m),
    replace: (idx) => {
      replacedIdx = idx
      const p = room.game.players[idx]
      p.kind = 'local'
      p.style = '均衡'
    },
  })
  room.peer.sendTo = (peerId, message) => {
    sent.set(peerId, JSON.parse(JSON.stringify(message)))
    return true
  }
  const activePeers = new Set(['p-old'])
  room.peer.getPeerIds = () => [...activePeers]

  room.receive({ type: 'hello', uid: 'u-alice', name: 'Alice' }, 'p-old')
  room.game = deal(room.roster)
  const aliceIdx = room.game.players.findIndex((p) => p.id === 'u-alice')
  const aliceHole = [...room.game.players[aliceIdx].hole]

  // Simulate disconnect -> immediately marked offline but still human.
  activePeers.delete('p-old')
  room.leave('p-old')
  assert.equal(room.game.players[aliceIdx].online, false)
  assert.equal(room.game.players[aliceIdx].kind, 'human')

  // After grace period -> temporary AI autopilot kicks in.
  await new Promise((r) => setTimeout(r, 60))
  assert.equal(replacedIdx, aliceIdx)
  assert.equal(room.game.players[aliceIdx].kind, 'local')
  assert.equal(room.game.players[aliceIdx].autoPilot, true)

  // Stranger is still denied.
  room.receive({ type: 'hello', uid: 'u-stranger', name: 'Stranger' }, 'p-stranger')
  assert.equal(sent.get('p-stranger').type, 'deny')

  // Alice reconnects with a brand new peerId -> reclaims seat and gets her hole cards.
  activePeers.add('p-new')
  room.receive({ type: 'hello', uid: 'u-alice', name: 'Alice' }, 'p-new')
  assert.equal(room.game.players[aliceIdx].kind, 'human')
  assert.equal(room.game.players[aliceIdx].online, true)
  assert.equal(room.game.players[aliceIdx].autoPilot, false)
  assert.deepEqual(sent.get('p-new').game.players[aliceIdx].hole, aliceHole)

  // Stale disconnect from old peerId must not mark Alice offline again.
  room.leave('p-old')
  assert.equal(room.game.players[aliceIdx].online, true)

  room.close()
})

test('monotonic rev rejects stale snapshots and sync-req returns latest state', () => {
  const sent = new Map()
  const host = new Room({ repoId: 'test/rev', name: 'Host', update() {}, error() {}, action() {} })
  host.peer.sendTo = (peerId, msg) => sent.set(peerId, JSON.parse(JSON.stringify(msg)))
  host.peer.getPeerIds = () => ['g1']
  host.receive({ type: 'hello', uid: 'u-bob', name: 'Bob' }, 'g1')
  host.game = deal(host.roster)
  host.sync()
  const rev1 = sent.get('g1')
  host.sync()
  const rev2 = sent.get('g1')
  assert.ok(rev2.rev > rev1.rev)

  // Guest rejects older rev snapshot.
  let updates = 0
  const guest = new Room({
    repoId: 'test/rev',
    uid: 'u-bob',
    name: 'Bob',
    code: '1234',
    update: () => updates++,
    error() {},
    action() {},
  })
  guest.peer.hostId = 'host-peer'
  guest.receive(rev2, 'host-peer')
  assert.equal(updates, 1)
  guest.receive(rev1, 'host-peer')
  assert.equal(updates, 1, 'stale snapshot with lower rev must be ignored')

  // sync-req returns current authoritative state from host.
  sent.clear()
  host.receive({ type: 'sync-req' }, 'g1')
  assert.equal(sent.get('g1').type, 'state')
  assert.equal(sent.get('g1').rev, rev2.rev)

  // Reconnecting WSS on guest triggers sync-req; on host triggers state broadcast.
  let guestSyncRequested = false
  guest.peer.getPeerCount = () => 1
  guest.peer.sendTo = (id, msg) => {
    if (id === 'host-peer' && msg.type === 'sync-req') guestSyncRequested = true
    return true
  }
  guest.peer.onStatus('reconnected')
  assert.equal(guestSyncRequested, true)

  sent.clear()
  host.peer.onStatus('reconnected')
  assert.equal(sent.get('g1').type, 'state')
  assert.ok(sent.get('g1').rev > rev2.rev)

  host.close()
  guest.close()
})

test('lobby allows customizing name, avatarKey, team and avoids autoName collisions', () => {
  const broadcasts = []
  const host = new Room({
    repoId: 'test/lobby-custom',
    name: '五条悟',
    avatarKey: '五条悟',
    nameTemplate: 'jujutsu',
    update() {},
    error() {},
    action() {},
  })
  host.peer.broadcast = (msg) => broadcasts.push(JSON.parse(JSON.stringify(msg)))
  host.peer.getPeerIds = () => ['p1']

  // Guest joins with colliding autoName '五条悟' -> host auto-assigns a different name from template.
  host.receive(
    { type: 'hello', uid: 'u-g1', name: '五条悟', autoName: true, nameTemplate: 'jujutsu', avatarKey: '' },
    'p1'
  )
  assert.equal(host.roster.length, 2)
  assert.notEqual(host.roster[1].name, '五条悟', 'autoName collision must be avoided')
  assert.equal(host.roster[0].team, 0)
  assert.equal(host.roster[1].team, 1)

  // Guest updates profile (name, avatarKey, team) in lobby.
  host.receive({ type: 'profile', name: '自定义大佬', avatarKey: '路飞', team: 0 }, 'p1')
  assert.equal(host.roster[1].name, '自定义大佬')
  assert.equal(host.roster[1].avatarKey, '路飞')
  assert.equal(host.roster[1].team, 0)

  // Host updates own profile and toggles guest team.
  assert.equal(host.updateProfile({ name: '房主大哥', avatarKey: '漩涡鸣人', team: 1, targetIndex: 0 }), true)
  assert.equal(host.roster[0].name, '房主大哥')
  assert.equal(host.roster[0].avatarKey, '漩涡鸣人')
  assert.equal(host.roster[0].team, 1)
  assert.equal(host.name, '房主大哥')
  assert.equal(host.avatarKey, '漩涡鸣人')

  // Deal preserves avatarKey and custom team assignments.
  const g = deal(host.roster, { teams: true })
  assert.equal(g.players[0].avatarKey, '漩涡鸣人')
  assert.equal(g.players[0].team, 1)
  assert.equal(g.players[1].avatarKey, '路飞')
  assert.equal(g.players[1].team, 0)

  host.close()
})
