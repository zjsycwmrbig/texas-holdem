import { bestFive, handName, pot, roundChips, toCents } from './poker.js'

export const MAX_HISTORY = 100

export function modeLabel(g, room) {
  if (room) return '好友房间 ' + room.code
  if (g.players.some((p) => p.kind === 'remote')) return 'DeepSeek 对战'
  if (g.lesson) return 'AI 翻牌练习'
  return 'AI 练习桌'
}

// Record only information visible to `seat` — never persist hidden opponent cards.
export function buildRecord(g, seat, room, now = Date.now()) {
  if (!g?.result) return null
  const me = g.players[seat]
  if (!me) return null
  const totalPot = pot(g)
  const myPayout = g.result.payouts[seat] || 0
  const myDelta = roundChips(myPayout - me.paid)
  const winnerSet = new Set(g.result.pots.filter((v) => !v.refund).flatMap((v) => v.winners))
  const winners = [...winnerSet].map((i) => g.players[i].name)
  const players = g.players.map((p, i) => {
    const show = i === seat || (g.result.showdown && !p.folded)
    const payout = g.result.payouts[i] || 0
    const best = show && !p.folded && p.hole?.length === 2 ? bestFive([...p.hole, ...g.board]) : null
    return {
      name: p.name,
      avatar: p.avatar,
      avatarKey: p.avatarKey || '',
      isMe: i === seat,
      kind: p.kind,
      team: p.team,
      folded: p.folded,
      winner: winnerSet.has(i),
      hole: show && p.hole?.length === 2 ? [...p.hole] : [],
      bestCards: best ? best.cards : [],
      hand: p.folded ? '弃牌' : best ? best.name : show && p.hole?.length === 2 ? handName([...p.hole, ...g.board]) : '未亮牌',
      paid: p.paid,
      payout,
      delta: roundChips(payout - p.paid),
    }
  })
  return {
    id: `${now}-${g.number}-${Math.floor(Math.random() * 10000)}`,
    ts: now,
    handNumber: g.number,
    mode: modeLabel(g, room),
    bb: g.bb,
    teams: !!g.teams,
    pot: totalPot,
    paid: me.paid,
    payout: myPayout,
    delta: myDelta,
    showdown: !!g.result.showdown,
    myHole: me.hole?.length === 2 ? [...me.hole] : [],
    board: [...g.board],
    myHand: me.folded ? '弃牌' : me.hole?.length === 2 ? handName([...me.hole, ...g.board]) : '未知',
    winners,
    pots: g.result.pots.map((entry) => ({
      amount: entry.amount,
      refund: !!entry.refund,
      reason: entry.reason || '',
      winners: entry.winners.map((i) => g.players[i].name),
    })),
    players,
  }
}

export function sanitizeHistory(list) {
  if (!Array.isArray(list)) return []
  return list
    .filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.ts === 'number' &&
        typeof item.delta === 'number' &&
        typeof item.pot === 'number' &&
        Array.isArray(item.players)
    )
    .slice(0, MAX_HISTORY)
}

export function appendHistory(list, record) {
  if (!record) return sanitizeHistory(list)
  return [record, ...sanitizeHistory(list)].slice(0, MAX_HISTORY)
}

export function summarizeHistory(list) {
  const items = sanitizeHistory(list)
  const total = items.length
  const wins = items.filter((item) => toCents(item.delta) > 0).length
  const losses = items.filter((item) => toCents(item.delta) < 0).length
  const net = roundChips(items.reduce((sum, item) => sum + item.delta, 0))
  const winRate = total ? Math.round((wins / total) * 100) : 0
  return { total, wins, losses, net, winRate }
}

// Compute local-only historical performance for a specific table player (matched by name or isMe).
export function playerLocalStats(player, records = []) {
  const items = sanitizeHistory(records)
  const matches = []
  for (let i = 0; i < items.length; i++) {
    const rec = items[i]
    const entry = rec.players.find((p) => (player.isMe ? p.isMe : p.name === player.name))
    if (!entry) continue
    matches.push({
      historyIndex: i,
      ts: rec.ts,
      handNumber: rec.handNumber,
      mode: rec.mode,
      pot: rec.pot,
      hand: entry.hand || '未知',
      delta: roundChips(entry.delta || 0),
      winner: !!entry.winner,
      folded: !!entry.folded,
    })
  }
  const total = matches.length
  const wins = matches.filter((m) => toCents(m.delta) > 0).length
  const losses = matches.filter((m) => toCents(m.delta) < 0).length
  const net = roundChips(matches.reduce((s, m) => s + m.delta, 0))
  const bestWin = matches.reduce((mx, m) => (m.delta > mx ? m.delta : mx), 0)
  const worstLoss = matches.reduce((mn, m) => (m.delta < mn ? m.delta : mn), 0)
  const winRate = total ? Math.round((wins / total) * 100) : 0
  return {
    total,
    wins,
    losses,
    winRate,
    net,
    bestWin,
    worstLoss,
    recent: matches.slice(0, 5),
  }
}
