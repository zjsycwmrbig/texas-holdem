// Cards use rank + suit, e.g. As = ace of spades. No DOM or network dependencies.
export const ranks = '23456789TJQKA'
export const deck = [...'shdc'].flatMap((s) => [...ranks].map((r) => r + s))
export const streets = ['翻牌前', '翻牌', '转牌', '河牌']
export const hands = ['高牌', '一对', '两对', '三条', '顺子', '同花', '葫芦', '四条', '同花顺', '皇家同花顺']
export const rank = (c) => ranks.indexOf(c[0]) + 2

export const toCents = (n) => Math.round(Number(n) * 100)
export const fromCents = (c) => Math.round(c) / 100
export const roundChips = (n) => fromCents(toCents(n))

// Assign indivisible cents in seat order, symmetrically for credits and debts.
export function startingStacks(size, buyIn, buyInMode = 'each') {
  const cents = toCents(buyIn)
  if (buyInMode !== 'total') return Array(size).fill(fromCents(cents))
  const share = Math.trunc(cents / size)
  const extra = Math.abs(cents % size)
  return Array.from({ length: size }, (_, i) => fromCents(share + (i < extra ? Math.sign(cents) : 0)))
}

export function normalizeBreaker(breaker) {
  const mode = ['zero', 'unlimited', 'custom'].includes(breaker?.mode) ? breaker.mode : 'zero'
  const maxLoss = mode === 'custom' && Number(breaker?.maxLoss) > 0 ? roundChips(Number(breaker.maxLoss)) : 0
  const maxWin = mode === 'custom' && Number(breaker?.maxWin) > 0 ? roundChips(Number(breaker.maxWin)) : 0
  return { mode, maxLoss, maxWin }
}

// Resolve table settings before broadcasting the lobby, even when only the roster changed.
export function chipSettings(
  size,
  { buyIn, buyInMode, bb, autoBlind, preset, breaker, maxLossPct = null, maxWinPct = null }
) {
  const share = Math.abs(toCents(buyIn)) / (buyInMode === 'total' ? Math.max(1, size) : 1)
  if (autoBlind) bb = Math.max(2, fromCents(share / 100))
  const base = share ? share / 100 : bb * 100
  const ratios = { lose100: [100, 0], soft: [50, 100], guard: [100, 200], aa: [100, 100] }
  const limit = (pct) => (pct > 0 ? Math.max(0.01, roundChips((base * pct) / 100)) : 0)
  const lossPct = typeof maxLossPct === 'number' && Number.isFinite(maxLossPct) && maxLossPct >= 0 ? maxLossPct : null
  const winPct = typeof maxWinPct === 'number' && Number.isFinite(maxWinPct) && maxWinPct >= 0 ? maxWinPct : null
  if (Object.hasOwn(ratios, preset)) {
    const [lp, wp] = ratios[preset]
    breaker = { mode: 'custom', maxLoss: limit(lp), maxWin: limit(wp) }
    return { bb, base, breaker: normalizeBreaker(breaker), maxLossPct: lp, maxWinPct: wp }
  }
  if (breaker?.mode === 'custom' && (lossPct !== null || winPct !== null)) {
    breaker = {
      mode: 'custom',
      maxLoss: lossPct !== null ? limit(lossPct) : breaker.maxLoss,
      maxWin: winPct !== null ? limit(winPct) : breaker.maxWin,
    }
  }
  return { bb, base, breaker: normalizeBreaker(breaker), maxLossPct: lossPct, maxWinPct: winPct }
}

export function available(g, p) {
  const b = g.breaker || { mode: 'zero', maxLoss: 0, maxWin: 0 }
  if (b.mode === 'zero') return Math.max(0, roundChips(p.stack))
  if (b.mode === 'unlimited') return Infinity
  if (b.maxLoss > 0) return Math.max(0, roundChips(b.maxLoss + p.net - p.paid))
  return Infinity
}

export function canActMore(g, p) {
  return !p.folded && toCents(available(g, p)) > 0
}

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

function orderBestFive(cards, kind) {
  const counts = new Map()
  for (const c of cards) counts.set(rank(c), (counts.get(rank(c)) || 0) + 1)
  // Wheel straight (A-2-3-4-5): place Ace at the low end.
  if (kind === 4 || kind === 8) {
    const vals = cards.map(rank)
    if (vals.includes(14) && vals.includes(2) && vals.includes(5)) {
      return [...cards].sort((a, b) => (rank(b) === 14 ? 1 : rank(b)) - (rank(a) === 14 ? 1 : rank(a)))
    }
  }
  return [...cards].sort((a, b) => {
    const diff = counts.get(rank(b)) - counts.get(rank(a))
    return diff || rank(b) - rank(a)
  })
}

export function bestFive(cards) {
  const valid = (cards || []).filter((c) => typeof c === 'string' && c.length === 2)
  if (!valid.length) return { name: '高牌', score: 0, cards: [] }
  if (valid.length <= 5) {
    const score = evaluate(valid)
    const kind = Math.floor(score / 15 ** 5)
    return { name: hands[kind], score, cards: orderBestFive(valid, kind) }
  }
  let bestScore = -1
  let bestCombo = valid.slice(0, 5)
  const n = valid.length
  for (let a = 0; a < n - 4; a++)
    for (let b = a + 1; b < n - 3; b++)
      for (let c = b + 1; c < n - 2; c++)
        for (let d = c + 1; d < n - 1; d++)
          for (let e = d + 1; e < n; e++) {
            const combo = [valid[a], valid[b], valid[c], valid[d], valid[e]]
            const sc = evaluate(combo)
            if (sc > bestScore) {
              bestScore = sc
              bestCombo = combo
            }
          }
  const kind = Math.floor(bestScore / 15 ** 5)
  return { name: hands[kind], score: bestScore, cards: orderBestFive(bestCombo, kind) }
}

export const pot = (g) => roundChips(g.players.reduce((n, p) => n + p.paid, 0))

function shuffled() {
  const cards = [...deck]
  const random = crypto.getRandomValues(new Uint32Array(cards.length))
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor((random[i] / 2 ** 32) * (i + 1))
    ;[cards[i], cards[j]] = [cards[j], cards[i]]
  }
  return cards
}

function pay(g, p, value) {
  const cap = available(g, p)
  const amount = roundChips(Math.max(0, Math.min(value, cap)))
  p.bet = roundChips(p.bet + amount)
  p.paid = roundChips(p.paid + amount)
  p.stack = roundChips(p.stack - amount)
  return amount
}

function log(g, seat, label, amount = 0) {
  g.history.push({ street: g.street, seat, label, amount })
  g.players[seat].last = { label, amount }
}

// Starting left of the button also gives the heads-up button the last card.
export function dealOrder(size, dealer) {
  return Array.from({ length: size * 2 }, (_, i) => (dealer + 1 + i) % size)
}

export function deal(roster, options = {}) {
  return startHand(roster, options)
}

export function cardsNeeded(size, burn) {
  return size * 2 + 5 + (burn ? 3 : 0)
}

function startHand(
  roster,
  {
    number = 1, dealer = 0, bb = 20, buyIn = 2000, buyInMode = 'each', teams = false,
    tracker = false, burn = true, continuous = false, lesson = false, breaker,
  },
  previous
) {
  const size = roster.length
  if (size < 2 || size > 6 || (lesson && size !== 5)) throw Error('座位数无效')
  const normBreaker = normalizeBreaker(breaker)
  const normBb = roundChips(Number(bb))
  if (!Number.isFinite(normBb) || toCents(normBb) < 2) throw Error('大盲注至少为 0.02')
  const normBuyIn = Number.isFinite(Number(buyIn)) ? roundChips(Number(buyIn)) : 2000
  const initial = startingStacks(size, normBuyIn, buyInMode)
  if (normBreaker.mode === 'zero' && initial.some((n) => n <= 0))
    throw Error('常规模式下每人的初始筹码必须大于 0')
  if (lesson) dealer = 3
  // Reserve a full runout before dealing, even if the hand later ends early.
  const reuse = continuous && previous && previous.cards.length >= cardsNeeded(size, burn)
  const cards = reuse ? [...previous.cards] : shuffled()
  const stockAtDeal = cards.length
  const deckNumber = reuse ? previous.deckNumber : (previous?.deckNumber ?? 0) + 1
  // Only the introductory example has a fixed hand and flop. Everything else is shuffled.
  const example = ['As', 'Qs', 'Qh', '8s', '4c']
  if (lesson) cards.splice(0, cards.length, ...cards.filter((c) => !example.includes(c)))
  const players = roster.map(({ id, name, kind, avatar, avatarKey, style, team, stack, net, online, autoPilot }, i) => {
    // Seats remain fixed between hands. Archive only what this seat was allowed to see.
    const seen = reuse && tracker ? view(previous, i) : null
    const hasStack = typeof stack === 'number' && Number.isFinite(stack)
    const carry = hasStack && (normBreaker.mode !== 'zero' || toCents(stack) > 0)
    return {
      id,
      name,
      kind,
      avatar,
      avatarKey: typeof avatarKey === 'string' ? avatarKey : '',
      style,
      team,
      online: online !== false,
      autoPilot: !!autoPilot,
      initialStack: initial[i],
      stack: carry ? roundChips(stack) : initial[i],
      net: roundChips(net || 0),
      hole: [],
      ...(seen ? { priorSeen: [...(seen.players[i].priorSeen || []), ...seen.board, ...seen.players.flatMap((p) => p.hole)] } : {}),
      bet: 0,
      paid: 0,
      actedAt: null,
      folded: false,
      last: null,
    }
  })
  for (const seat of dealOrder(size, dealer)) {
    const hand = players[seat].hole
    hand.push(lesson && !seat ? example[hand.length] : cards.shift())
  }
  // Leave a random burn above the fixed tutorial flop when enabled.
  if (lesson) cards.splice(burn ? 1 : 0, 0, ...example.slice(2))
  const sbSeat = size === 2 ? dealer : (dealer + 1) % size
  const bbSeat = (sbSeat + 1) % size
  const g = {
    number,
    dealer,
    bb: normBb,
    buyIn: normBuyIn,
    buyInMode,
    breaker: normBreaker,
    sbSeat,
    bbSeat,
    teams,
    tracker,
    burn,
    continuous,
    stockAtDeal,
    deckNumber,
    lesson,
    players,
    cards,
    burned: [],
    muck: [],
    board: [],
    street: 0,
    target: normBb,
    minRaise: normBb,
    history: [],
    actor: -1,
    result: null,
  }
  const sbAmount = roundChips(normBb / 2)
  log(g, sbSeat, '小盲', pay(g, players[sbSeat], sbAmount))
  log(g, bbSeat, '大盲', pay(g, players[bbSeat], normBb))
  advance(g, bbSeat)
  if (lesson) {
    for (let i = 0; i < size; i++) act(g, g.actor, { type: legal(g).call ? 'call' : 'check' })
    act(g, g.actor, { type: 'raise', to: roundChips(normBb * 2) })
  }
  return g
}

export function nextHand(g, { resetTriggered = false, continueUnlimited = false } = {}) {
  if (!g.result) throw Error('牌局尚未结束')
  const triggeredSeats = new Set((g.result.triggers || []).map((t) => t.seat))
  const nextPlayers = g.players.map((p, i) => {
    if (resetTriggered && triggeredSeats.has(i)) {
      return { ...p, net: 0, stack: p.initialStack }
    }
    return p
  })
  const breaker = continueUnlimited ? { mode: 'unlimited', maxLoss: 0, maxWin: 0 } : g.breaker
  return startHand(
    nextPlayers,
    { ...g, breaker, number: g.number + 1, dealer: (g.dealer + 1) % g.players.length, lesson: false },
    g
  )
}

export function legal(g) {
  if (g.result) return null
  const p = g.players[g.actor]
  const avail = available(g, p)
  const unlimited = !Number.isFinite(avail)
  const need = Math.max(0, roundChips(g.target - p.bet))
  const call = unlimited ? need : roundChips(Math.min(avail, need))
  // An incomplete all-in doesn't reopen betting until the cumulative increase is a full raise.
  const reopened = p.actedAt === null || toCents(g.target - p.actedAt) >= toCents(g.minRaise)
  const other = g.players.some((q) => p !== q && canActMore(g, q))
  const min = unlimited
    ? roundChips(g.target + g.minRaise)
    : roundChips(Math.min(p.bet + avail, g.target + g.minRaise))
  const max = unlimited
    ? roundChips(Math.max(min + g.bb * 10, g.target + Math.max(pot(g) * 3, g.bb * 20)))
    : roundChips(p.bet + avail)
  const canRaise = reopened && other && toCents(max) > toCents(g.target)
  return {
    call,
    max,
    min,
    canRaise,
    unlimited,
    available: avail,
    actions: ['fold', toCents(call) > 0 ? 'call' : 'check', ...(canRaise ? ['raise'] : [])],
  }
}

export function validMove(g, move) {
  const l = legal(g)
  if (!l || !l.actions.includes(move?.type)) return false
  if (move.type !== 'raise') return true
  if (typeof move.to !== 'number' || !Number.isFinite(move.to)) return false
  if (Math.abs(move.to - roundChips(move.to)) > 1e-6) return false
  return toCents(move.to) >= toCents(l.min) && toCents(move.to) <= toCents(l.max)
}

export function act(g, seat, move) {
  if (seat !== g.actor || !validMove(g, move)) throw Error('当前不能这样行动')
  const p = g.players[seat]
  let amount = 0,
    label
  if (move.type === 'fold') {
    p.folded = true
    // Keep the original hole reference for the owner's private hand review.
    g.muck.push(p.hole)
    label = '弃牌'
  } else if (move.type === 'check') {
    label = '过牌'
  } else if (move.type === 'call') {
    amount = pay(g, p, roundChips(g.target - p.bet))
    label = toCents(available(g, p)) > 0 ? '跟注' : '全下'
  } else {
    pay(g, p, roundChips(move.to - p.bet))
    label = toCents(available(g, p)) <= 0 ? '全下至' : toCents(g.target) > 0 ? '加注至' : '下注'
    amount = p.bet
    g.minRaise = roundChips(Math.max(g.minRaise, p.bet - g.target))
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
  const able = live.filter((p) => canActMore(g, p))
  if (able.length === 1) g.target = roundChips(Math.max(...live.map((p) => p.bet)))
  for (;;) {
    for (let i = 1; i <= ps.length; i++) {
      const seat = (after + i) % ps.length,
        p = ps[seat]
      if (!canActMore(g, p)) continue
      if (toCents(p.bet) < toCents(g.target) || (p.actedAt === null && able.length > 1)) {
        g.actor = seat
        return
      }
    }
    if (g.street === 3) return settle(g, true)
    g.street++
    if (g.burn) g.burned.push(g.cards.shift())
    g.board.push(...g.cards.splice(0, g.street === 1 ? 3 : 1))
    g.target = 0
    g.minRaise = g.bb
    for (const p of ps) {
      p.bet = 0
      p.actedAt = null
      if (canActMore(g, p)) p.last = null
    }
    after = g.dealer
  }
}

// Build a layer for each distinct contribution. Split odd chips clockwise left of the button.
export function distribute(players, dealer, scores) {
  const allIntegers = players.every((p) => toCents(p.paid) % 100 === 0)
  const scale = allIntegers ? 1 : 100
  const toUnits = (v) => Math.round(Number(v) * scale)
  const fromUnits = (u) => roundChips(u / scale)

  const levels = [...new Set(players.map((p) => toUnits(p.paid)))].filter(Boolean).sort((a, b) => a - b)
  const payoutUnits = players.map(() => 0),
    pots = []
  let previous = 0
  for (const level of levels) {
    const seats = players
      .map((_, i) => (dealer + 1 + i) % players.length)
      .filter((i) => toUnits(players[i].paid) >= level)
    const amountUnits = (level - previous) * seats.length
    previous = level
    const eligible = seats.filter((i) => !players[i].folded)
    const best = Math.max(...eligible.map((i) => scores[i]))
    const winners = eligible.filter((i) => scores[i] === best)
    if (!winners.length) throw Error('底池缺少有效玩家')
    winners.forEach((i, k) => {
      payoutUnits[i] += Math.floor(amountUnits / winners.length) + Number(k < amountUnits % winners.length)
    })
    pots.push({ amount: fromUnits(amountUnits), winners, refund: seats.length === 1 })
  }
  return { payouts: payoutUnits.map(fromUnits), pots }
}

function applyWinCap(g, payouts, pots) {
  const maxWin = g.breaker?.mode === 'custom' ? g.breaker.maxWin : 0
  if (!(maxWin > 0)) return
  const ps = g.players
  let excessCents = 0
  ps.forEach((p, i) => {
    const allowedGain = Math.max(0, toCents(maxWin - p.net))
    const actualGain = toCents(payouts[i] - p.paid)
    if (actualGain > allowedGain) {
      const cut = actualGain - allowedGain
      payouts[i] = fromCents(toCents(payouts[i]) - cut)
      excessCents += cut
    }
  })
  if (excessCents <= 0) return

  // Refund capped excess proportionally to net-losing contributors to keep chips conserved.
  const order = ps.map((_, i) => (g.dealer + 1 + i) % ps.length)
  const losers = order
    .map((i) => ({ seat: i, loss: Math.max(0, toCents(ps[i].paid - payouts[i])) }))
    .filter((entry) => entry.loss > 0)
  const totalLoss = losers.reduce((sum, entry) => sum + entry.loss, 0)
  if (totalLoss <= 0) return

  let remaining = excessCents
  const shares = losers.map((entry) => {
    const raw = (excessCents * entry.loss) / totalLoss
    const floored = Math.min(entry.loss, Math.floor(raw))
    remaining -= floored
    return { ...entry, add: floored, frac: raw - floored }
  })
  shares
    .sort((a, b) => b.frac - a.frac)
    .forEach((entry) => {
      if (remaining > 0 && entry.add < entry.loss) {
        entry.add += 1
        remaining -= 1
      }
    })
  const refundedSeats = []
  let refundedTotal = 0
  for (const entry of shares) {
    if (entry.add > 0) {
      payouts[entry.seat] = fromCents(toCents(payouts[entry.seat]) + entry.add)
      refundedSeats.push(entry.seat)
      refundedTotal += entry.add
    }
  }
  if (refundedTotal > 0) {
    pots.push({ amount: fromCents(refundedTotal), winners: refundedSeats, refund: true, reason: 'cap' })
  }
}

function settle(g, showdown) {
  const scores = g.players.map((p) => (showdown && !p.folded ? evaluate([...g.board, ...p.hole]) : 0))
  const { payouts, pots } = distribute(g.players, g.dealer, scores)
  applyWinCap(g, payouts, pots)
  g.players.forEach((p, i) => {
    p.stack = roundChips(p.stack + payouts[i])
    p.net = roundChips(p.net + payouts[i] - p.paid)
  })
  const triggers = []
  if (g.breaker?.mode === 'custom') {
    g.players.forEach((p, i) => {
      if (g.breaker.maxLoss > 0 && toCents(p.net) <= -toCents(g.breaker.maxLoss)) {
        triggers.push({ seat: i, type: 'loss', limit: g.breaker.maxLoss, net: p.net })
      }
      if (g.breaker.maxWin > 0 && toCents(p.net) >= toCents(g.breaker.maxWin)) {
        triggers.push({ seat: i, type: 'win', limit: g.breaker.maxWin, net: p.net })
      }
    })
  }
  g.result = { showdown, payouts, pots, triggers }
  g.actor = -1
}

// This is the only game snapshot sent to a player. Never transmit deck order, even after showdown.
export function view(g, seat) {
  const { cards, burned, muck, ...state } = g
  return {
    ...state,
    players: g.players.map((p, i) => {
      const { actedAt, priorSeen, ...visible } = p
      return {
        ...visible,
        hole: i === seat || (g.result?.showdown && !p.folded) ? [...p.hole] : [],
        ...(seat === i && priorSeen ? { priorSeen: [...priorSeen] } : {}),
        ...(seat === i ? { actedAt } : {}),
      }
    }),
  }
}
