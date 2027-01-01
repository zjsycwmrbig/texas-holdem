// Cards use rank + suit, e.g. As = ace of spades. No DOM or network dependencies.
export const ranks = '23456789TJQKA'
export const deck = [...'shdc'].flatMap((s) => [...ranks].map((r) => r + s))
export const streets = ['翻牌前', '翻牌', '转牌', '河牌']
export const hands = ['高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺', '皇家同花顺']
export const rank = (c) => ranks.indexOf(c[0]) + 2

function straight(values) {
  const all = new Set(values)
  if (all.has(14)) all.add(1)
  let run = 0
  for (let n = 14; n; n--) {
    run = all.has(n) ? run + 1 : 0
    if (run === 5) return n + 4
  }
}

// Base 15 encodes the category and up to five kickers for integer comparison.
export function evaluate(cards) {
  const groups = new Map(),
    suits = new Map()
  for (const card of cards) {
    const v = rank(card),
      suit = card[1]
    groups.set(v, (groups.get(v) || 0) + 1)
    if (!suits.has(suit)) suits.set(suit, [])
    suits.get(suit).push(v)
  }
  const values = [...groups.keys()].sort((a, b) => b - a)
  const flush = [...suits.values()].find((g) => g.length >= 5)
  const byCount = (n) => values.filter((v) => groups.get(v) >= n)
  const score = (kind, ...parts) => {
    let result = kind
    for (let i = 0; i < 5; i++) result = result * 15 + (parts[i] || 0)
    return result
  }
  if (flush) {
    const high = straight(flush)
    if (high) return score(high === 14 ? 9 : 8, high)
  }
  const [four] = byCount(4),
    [three] = byCount(3),
    pairs = byCount(2)
  if (four)
    return score(
      7,
      four,
      values.find((v) => v !== four)
    )
  if (three && pairs.length > 1)
    return score(
      6,
      three,
      pairs.find((v) => v !== three)
    )
  if (flush) return score(5, ...flush.sort((a, b) => b - a))
  const high = straight(values)
  if (high) return score(4, high)
  // A triplet leaves two kicker slots in a five-card hand, a pair leaves three.
  if (three) return score(3, three, ...values.filter((v) => v !== three).slice(0, 2))
  if (pairs.length >= 2)
    return score(
      2,
      pairs[0],
      pairs[1],
      values.find((v) => v !== pairs[0] && v !== pairs[1])
    )
  if (pairs.length) return score(1, pairs[0], ...values.filter((v) => v !== pairs[0]).slice(0, 3))
  return score(0, ...values)
}

export const handName = (cards) => hands[Math.floor(evaluate(cards) / 15 ** 5)]
export const pot = (g) => g.players.reduce((n, p) => n + p.paid, 0)

function shuffled() {
  const cards = [...deck]
  const random = crypto.getRandomValues(new Uint32Array(cards.length))
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor((random[i] / 2 ** 32) * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

function pay(p, value) {
  const amount = Math.min(value, p.stack)
  p.bet += amount
  p.paid += amount
  p.stack -= amount
  return amount
}

function log(g, seat, label, amount = 0) {
  g.history.push({ street: g.street, seat, label, amount })
  g.players[seat].last = { label, amount }
}

export function deal(
  roster,
  { number = 1, dealer = 0, bb = 20, buyIn = 2000, teams = false, lesson = false } = {}
) {
  const size = roster.length
  if (size < 2 || size > 6 || (lesson && size !== 5)) throw Error('座位数无效')
  if (lesson) dealer = 3
  const cards = shuffled()
  // Only the introductory example has a fixed hand and flop. Everything else is shuffled.
  const example = ['As', 'Qs', 'Qh', '8s', '4c']
  if (lesson) cards.splice(0, cards.length, ...cards.filter((c) => !example.includes(c)))
  const players = roster.map(({ id, name, kind, avatar, style, team, stack, net }, i) => ({
    id,
    name,
    kind,
    avatar,
    style,
    team,
    stack: stack || buyIn,
    net: net || 0,
    hole: lesson && !i ? example.slice(0, 2) : cards.splice(0, 2),
    bet: 0,
    paid: 0,
    actedAt: null,
    folded: false,
    last: null,
  }))
  if (lesson) cards.unshift(...example.slice(2))
  const sbSeat = size === 2 ? dealer : (dealer + 1) % size
  const bbSeat = (sbSeat + 1) % size
  const g = {
    number,
    dealer,
    bb,
    buyIn,
    sbSeat,
    bbSeat,
    teams,
    lesson,
    players,
    cards,
    board: [],
    street: 0,
    target: bb,
    minRaise: bb,
    history: [],
    actor: -1,
    result: null,
  }
  log(g, sbSeat, '小盲', pay(players[sbSeat], bb / 2))
  log(g, bbSeat, '大盲', pay(players[bbSeat], bb))
  advance(g, bbSeat)
  if (lesson) {
    for (let i = 0; i < size; i++) act(g, g.actor, { type: legal(g).call ? 'call' : 'check' })
    act(g, g.actor, { type: 'raise', to: bb * 2 })
  }
  return g
}

export function nextHand(g) {
  if (!g.result) throw Error('牌局尚未结束')
  return deal(g.players, {
    ...g,
    number: g.number + 1,
    dealer: (g.dealer + 1) % g.players.length,
    lesson: false,
  })
}

export function legal(g) {
  if (g.result) return null
  const p = g.players[g.actor]
  const call = Math.min(p.stack, g.target - p.bet)
  const max = p.bet + p.stack
  // An incomplete all-in doesn't reopen betting until the cumulative increase is a full raise.
  const reopened = p.actedAt === null || g.target - p.actedAt >= g.minRaise
  const other = g.players.some((q) => p !== q && !q.folded && q.stack > 0)
  const canRaise = reopened && other && max > g.target
  const min = Math.min(max, g.target + g.minRaise)
  return {
    call,
    max,
    min,
    canRaise,
    actions: ['fold', call ? 'call' : 'check', ...(canRaise ? ['raise'] : [])],
  }
}

export function validMove(g, move) {
  const l = legal(g)
  return (
    !!l &&
    l.actions.includes(move?.type) &&
    (move.type !== 'raise' || (Number.isSafeInteger(move.to) && move.to >= l.min && move.to <= l.max))
  )
}

export function act(g, seat, move) {
  if (seat !== g.actor || !validMove(g, move)) throw Error('当前不能这样行动')
  const p = g.players[seat]
  let amount = 0,
    label
  if (move.type === 'fold') {
    p.folded = true
    label = '弃牌'
  } else if (move.type === 'check') {
    label = '过牌'
  } else if (move.type === 'call') {
    amount = pay(p, g.target - p.bet)
    label = p.stack ? '跟注' : '全下'
  } else {
    pay(p, move.to - p.bet)
    label = !p.stack ? '全下至' : g.target ? '加注至' : '下注'
    amount = p.bet
    g.minRaise = Math.max(g.minRaise, p.bet - g.target)
    g.target = p.bet
  }
  p.actedAt = g.target
  log(g, seat, label, amount)
  advance(g, seat)
}

function advance(g, after) {
  const ps = g.players
  const live = ps.filter((p) => !p.folded)
  if (live.length === 1) return settle(g, false)
  const able = live.filter((p) => p.stack > 0)
  if (able.length === 1) g.target = Math.max(...live.map((p) => p.bet))
  for (;;) {
    for (let i = 1; i <= ps.length; i++) {
      const seat = (after + i) % ps.length,
        p = ps[seat]
      if (p.folded || !p.stack) continue
      if (p.bet < g.target || (p.actedAt === null && able.length > 1)) {
        g.actor = seat
        return
      }
    }
    if (g.street === 3) return settle(g, true)
    g.street++
    g.board.push(...g.cards.splice(0, g.street === 1 ? 3 : 1))
    g.target = 0
    g.minRaise = g.bb
    for (const p of ps) {
      p.bet = 0
      p.actedAt = null
      if (!p.folded && p.stack) p.last = null
    }
    after = g.dealer
  }
}

// Build a layer for each distinct contribution. Split odd chips clockwise left of the button.
export function distribute(players, dealer, scores) {
  const levels = [...new Set(players.map((p) => p.paid))].filter(Boolean).sort((a, b) => a - b)
  const payouts = players.map(() => 0),
    pots = []
  let previous = 0
  for (const level of levels) {
    const seats = players
      .map((_, i) => (dealer + 1 + i) % players.length)
      .filter((i) => players[i].paid >= level)
    const amount = (level - previous) * seats.length
    previous = level
    const eligible = seats.filter((i) => !players[i].folded)
    const best = Math.max(...eligible.map((i) => scores[i]))
    const winners = eligible.filter((i) => scores[i] === best)
    if (!winners.length) throw Error('底池缺少有效玩家')
    winners.forEach((i, k) => {
      payouts[i] += Math.floor(amount / winners.length) + Number(k < amount % winners.length)
    })
    pots.push({ amount, winners, refund: seats.length === 1 })
  }
  return { payouts, pots }
}

function settle(g, showdown) {
  const scores = g.players.map((p) => (showdown && !p.folded ? evaluate([...g.board, ...p.hole]) : 0))
  const { payouts, pots } = distribute(g.players, g.dealer, scores)
  g.players.forEach((p, i) => {
    p.stack += payouts[i]
    p.net += payouts[i] - p.paid
  })
  g.result = { showdown, payouts, pots }
  g.actor = -1
}

// This is the only game snapshot sent to a player. Never transmit deck order, even after showdown.
export function view(g, seat) {
  const { cards, ...state } = g
  return {
    ...state,
    players: g.players.map((p, i) => {
      const { actedAt, ...visible } = p
      return {
        ...visible,
        hole: i === seat || (g.result?.showdown && !p.folded) ? [...p.hole] : [],
        ...(seat === i ? { actedAt } : {}),
      }
    }),
  }
}
