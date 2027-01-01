import { LanPeer } from './lib/lan-webrtc.js'
import { view, validMove } from './poker.js'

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

export class Room {
  constructor({ repoId, localSignal, name, code, update, error, action, replace }) {
    this.host = !code
    this.code = code
    this.name = name
    this.update = update
    this.error = error
    this.action = action
    this.replace = replace
    this.roster = []
    this.peer = new LanPeer({
      repoId,
      localSignal,
      maxPlayers: 6,
      onPeerJoin: (id) => {
        if (this.closed || this.host) return
        this.peer.sendTo(id, { type: 'hello', name })
      },
      onPeerLeave: (id) => this.leave(id),
      onMessage: (data, id) => this.receive(data, id),
      onStatus: (status) => {
        if (this.closed) return
        if (status === 'signal-lost' && this.peer.getPeerCount()) return
        const reason = {
          timeout: '未找到房主，请检查房间码',
          'room-full': '房间已满',
          'signal-lost': '房间信令已断开，请重新连接',
          unavailable: '无法建立 WebRTC 直连，请检查网络隔离设置',
        }[status]
        if (reason && (!this.host || status === 'signal-lost')) this.fail(reason)
      },
    })
    this.id = this.peer.clientId
    if (this.host) this.roster.push({ id: this.id, kind: 'human', name, avatar: 0 })
  }

  async connect() {
    this.timer = setTimeout(() => this.fail('连接房间超时，请检查网络'), 22000)
    try {
      if (this.host) {
        this.code = await this.peer.createRoom()
        clearTimeout(this.timer)
        this.update()
      } else await this.peer.joinRoom(this.code)
    } catch {
      this.fail('连接房间服务失败，请检查网络')
    }
  }

  receive(data, id) {
    if (this.closed || !data) return
    if (!this.host) {
      if (id !== this.peer.hostId) return
      if (data.type === 'deny') return this.fail('房主已开局或座位已满')
      if (data.type === 'lobby' && !this.game && Array.isArray(data.roster)) {
        clearTimeout(this.timer)
        this.roster = data.roster
        this.teams = data.teams
        this.update()
      }
      if (data.type === 'state' && data.game?.players?.some((p) => p.id === this.id)) {
        clearTimeout(this.timer)
        this.game = data.game
        this.update()
      }
      return
    }
    if (data.type === 'hello' && !this.roster.some((p) => p.id === id)) {
      if (this.game || this.roster.length >= 6) return this.peer.sendTo(id, { type: 'deny' })
      this.roster.push({ id, kind: 'human', name: nickname(data.name) || '好友', avatar: this.freeAvatar() })
      this.sync()
    }
    if (data.type === 'act' && this.game) {
      if (acceptAction(this.game, id, data)) this.action(data.move)
      else this.sendState(id)
    }
  }

  freeAvatar() {
    return [1, 2, 3, 4, 5].find((n) => !this.roster.some((p) => p.avatar === n))
  }

  leave(id) {
    if (this.closed) return
    if (!this.host) return this.fail('已与房主断开连接')
    const index = this.roster.findIndex((p) => p.id === id)
    if (index < 0) return
    if (this.game) this.replace(index)
    else {
      this.roster.splice(index, 1)
      this.sync()
    }
  }

  sync() {
    if (!this.host || this.closed) return
    if (this.game) {
      for (const id of this.peer.getPeerIds()) this.sendState(id)
    } else {
      this.peer.broadcast({ type: 'lobby', roster: this.roster, teams: this.teams })
      this.update()
    }
  }

  sendState(id) {
    const seat = this.game.players.findIndex((p) => p.id === id && p.kind === 'human')
    if (seat >= 0) this.peer.sendTo(id, { type: 'state', game: view(this.game, seat) })
  }

  submit(move) {
    return this.peer.sendTo(this.peer.hostId, { type: 'act', turn: turn(this.game), move })
  }

  fail(message) {
    if (this.closed) return
    this.close()
    this.error(message)
  }

  close() {
    this.closed = true
    clearTimeout(this.timer)
    this.peer.close()
  }
}
