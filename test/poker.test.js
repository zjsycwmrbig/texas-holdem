import test from 'node:test'
import assert from 'node:assert/strict'
import { deal, dealOrder, act, legal, pot, view, nextHand, evaluate, handName, bestFive, distribute } from '../src/poker.js'

const roster = (n) => Array.from({ length: n }, (_, id) => ({ id }))
const play = (g, type, to) => act(g, g.actor, { type, to })
const hand = (s) => s.split(' ')

test('five-of-seven ranking, kickers and the wheel', () => {
  const examples = [
    'As Kh Qh 9d 7s 5s 2h',
    'As Ah Qd 2s 4c 9s 3h',
    '2h 2s 3c 3h 4c 7s 8d',
    '2s 2h 2d 4c 8s 9c Js',
    'Ad 2d 3d 5s 4c Kc Qc',
    '2d 3d 6d 7d Td 4s 5s',
    '2s 2c 2d 4d 4h 4c 5d',
    '3s 3h 3d 3c 4h 4c 4d',
    'Ac 2c 3c 4c 5c Qh Jc',
    'As Ks Qs Js Ts Tc Td',
  ]
  examples.forEach((s, i) => assert.equal(Math.floor(evaluate(hand(s)) / 15 ** 5), i))
  for (const [a, b] of [
    ['4h 4s 4c 2h 2d 2s Ah', '2h 2s 2c 4h 4d 5s Ah'],
    ['2s 3s 4s 5s 6h', '2h 3d 4h 5c As'],
    ['As 2s 7h 7c 4s 4h 3d', 'Kd Qs 7h 7c 4s 4h 3d'],
    ['2s 2c 8s 6s 4c', '2h 2d 8h 6h 3c'],
  ])
    assert.ok(evaluate(hand(a)) > evaluate(hand(b)))
})

test('unused cards cannot break a tie on the best five cards', () => {
  for (const board of ['Qh Qs Ac Kd 9c', 'Qh Qs Ac Ad 9c', 'Qh Qs Qc Ad 9c']) {
    const scores = ['8d 6s', '7s 2c'].map((hole) => evaluate(hand(`${board} ${hole}`)))
    assert.equal(scores[0], evaluate(hand(board)))
    assert.equal(scores[0], scores[1])
    assert.deepEqual(distribute([{ paid: 60 }, { paid: 60 }], 0, scores).payouts, [60, 60])
  }
})

test('lesson plays live from the flop, advances to normal play', () => {
  const g = deal(roster(5), { lesson: true })
  assert.equal(g.actor, 0)
  assert.equal(handName([...g.players[0].hole, ...g.board]), '一对')
  assert.equal(legal(g).call, 40)
  assert.equal(pot(g), 140)
  assert.throws(() => act(g, 2, { type: 'call' }))
  assert.throws(() => play(g, 'check'))
  assert.throws(() => play(g, 'raise', 79))
  assert.throws(() => play(g, 'raise', 100.123))
  while (!g.result) play(g, legal(g).call ? 'call' : 'check')
  assert.equal(g.board.length, 5)
  assert.equal(g.result.showdown, true)
  assert.equal(view(g, 0).players[1].hole.length, 2)
  const next = nextHand(g)
  assert.equal(next.dealer, 4)
  assert.equal(next.number, 2)
  assert.equal(next.lesson, false)
  assert.equal(next.street, 0)
})

test('deal clockwise twice, burn before each street and keep discards private', () => {
  assert.deepEqual(dealOrder(4, 2), [3, 0, 1, 2, 3, 0, 1, 2])
  assert.deepEqual(dealOrder(2, 0), [1, 0, 1, 0])
  const g = deal(roster(3))
  const top = g.cards.slice(0, 8)
  play(g, 'fold')
  assert.deepEqual(g.muck, [g.players[0].hole])
  play(g, 'call')
  play(g, 'check')
  assert.deepEqual(g.burned, [top[0]])
  assert.deepEqual(g.board, top.slice(1, 4))
  while (!g.result) play(g, 'check')
  assert.deepEqual(g.burned, [top[0], top[4], top[6]])
  assert.deepEqual(g.board, [top[1], top[2], top[3], top[5], top[7]])
  const other = view(g, 1)
  for (const key of ['muck', 'burned', 'cards']) assert.equal(key in other, false)
  assert.deepEqual(other.players[0].hole, [])
  assert.deepEqual(view(g, 0).players[0].hole, g.muck[0])
  const next = nextHand(g)
  assert.deepEqual(next.burned, [])
  assert.deepEqual(next.muck, [])
  play(next, 'fold')
  play(next, 'fold')
  assert.equal(next.burned.length, 0)
  assert.equal(next.cards.length, 46)
})

test('heads-up button posts small blind and acts last postflop', () => {
  const g = deal(roster(2))
  assert.equal(g.actor, 0)
  assert.equal(g.players[0].paid, 10)
  play(g, 'call')
  play(g, 'check')
  assert.equal(g.actor, 1)
  play(g, 'raise', 120)
  play(g, 'fold')
  assert.equal(g.players[1].stack, 2020)
  assert.equal(view(g, 0).players[1].hole.length, 0)
  const short = deal([{ stack: 50 }, { stack: 5 }])
  assert.ok(short.result?.showdown)
  assert.equal(short.burned.length, 3)
})

test('a short all-in cannot reopen a raise, but cumulative short raises can', () => {
  for (const bb of [200, 400]) {
    const g = deal([{ stack: 500 }, { stack: 150 }, { stack: bb }, { stack: 500 }])
    play(g, 'raise', 100)
    play(g, 'call')
    play(g, 'raise', 150)
    if (bb === 200) play(g, 'raise', bb)
    else play(g, 'call')
    assert.equal(legal(g).canRaise, bb === 200)
    if (bb === 400) assert.throws(() => play(g, 'raise', 300))
  }
})

test('main and side pots include dead chips, clockwise remainder and uncalled refund', () => {
  const ps = [51, 101, 101, 205, 51].map((paid, i) => ({ paid, folded: i === 4 }))
  const r = distribute(ps, 0, [100, 100, 90, 80, 200])
  assert.deepEqual(r.payouts, [127, 278, 0, 104, 0])
  assert.equal(r.pots.at(-1).refund, true)
})

test('random legal games finish, conserve chips, and hide all private information', () => {
  let seed = 713
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 1000; i++) {
    const ps = roster(2 + (i % 5)).map((p) => ({ ...p, stack: 1 + Math.floor(random() * 300) }))
    const g = deal(ps, { dealer: i % ps.length })
    const snapshot = view(g, 0)
    assert.equal('cards' in snapshot, false)
    for (const p of snapshot.players.slice(1)) {
      if (!g.result) assert.deepEqual(p.hole, [])
    }
    while (!g.result) {
      const { actions, min, max } = legal(g)
      const choice = random()
      const type = choice < 0.12 ? 'fold' : choice < 0.6 ? actions[1] : actions.at(-1)
      play(g, type, Math.floor(min + random() * (max + 1 - min)))
      assert.ok(g.history.length < 200)
    }
    assert.equal(
      g.players.reduce((n, p) => n + p.net, 0),
      0
    )
    assert.equal(
      g.players.reduce((n, p) => n + p.stack, 0),
      ps.reduce((n, p) => n + p.stack, 0)
    )
    const live = g.players.filter((p) => !p.folded).flatMap((p) => p.hole)
    const all = [...g.cards, ...g.board, ...g.burned, ...g.muck.flat(), ...live]
    assert.equal(g.burned.length, g.street)
    assert.equal(all.length, 52)
    assert.equal(new Set(all).size, 52)
  }
})

test('bestFive picks the exact 5 cards matching evaluate() for 7-card hands', () => {
  // Two pair: hole As 9c + board Ah Kd 9s 4h 2c -> best 5 should be A, A, 9, 9, K (not 4h/2c)
  const tp = bestFive(hand('As 9c Ah Kd 9s 4h 2c'))
  assert.equal(tp.name, '两对')
  assert.equal(tp.cards.length, 5)
  assert.equal(tp.score, evaluate(hand('As 9c Ah Kd 9s 4h 2c')))
  assert.equal(evaluate(tp.cards), tp.score)
  assert.ok(!tp.cards.includes('4h') && !tp.cards.includes('2c'))
  assert.deepEqual(
    tp.cards.map((c) => c[0]),
    ['A', 'A', '9', '9', 'K']
  )

  // Wheel straight: A-2-3-4-5 ordered 5-4-3-2-A
  const wheel = bestFive(hand('Ad 2s 3h 4c 5d Kh Qs'))
  assert.equal(wheel.name, '顺子')
  assert.deepEqual(
    wheel.cards.map((c) => c[0]),
    ['5', '4', '3', '2', 'A']
  )
  assert.equal(evaluate(wheel.cards), wheel.score)

  // Full house from 7 cards with two trips: 4s-4h-4d-2s-2h
  const fh = bestFive(hand('4h 4s 4c 2h 2d 2s Ah'))
  assert.equal(fh.name, '葫芦')
  assert.equal(fh.cards.length, 5)
  assert.equal(evaluate(fh.cards), fh.score)
  assert.deepEqual(
    fh.cards.map((c) => c[0]),
    ['4', '4', '4', '2', '2']
  )

  // Random 7-card hands: evaluate(bestFive(c).cards) must always equal evaluate(c)
  const suits = ['s', 'h', 'd', 'c']
  const rs = '23456789TJQKA'.split('')
  const deck = rs.flatMap((r) => suits.map((s) => r + s))
  let seed = 4242
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 150; i++) {
    const copy = [...deck]
    for (let j = 0; j < 7; j++) {
      const k = j + Math.floor(rnd() * (copy.length - j))
      ;[copy[j], copy[k]] = [copy[k], copy[j]]
    }
    const seven = copy.slice(0, 7)
    const b = bestFive(seven)
    assert.equal(b.cards.length, 5)
    assert.equal(b.score, evaluate(seven))
    assert.equal(evaluate(b.cards), b.score)
    assert.equal(b.name, handName(seven))
  }
})
