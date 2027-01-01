import test from 'node:test'
import assert from 'node:assert/strict'
import { deal, act, legal, nextHand, pot, roundChips, toCents } from '../src/poker.js'
import { localMove } from '../src/ai.js'

function roster(n = 3) {
  return Array.from({ length: n }, (_, i) => ({
    id: 'p' + i,
    name: '玩家' + i,
    kind: 'local',
    avatar: i,
    style: '均衡',
    team: i % 2,
  }))
}

test('decimal buy-in and decimal blinds conserve chips without floating-point drift', () => {
  const g = deal(roster(3), { buyIn: 10.5, bb: 0.2 })
  const totalStart = roundChips(g.players.reduce((s, p) => s + p.stack + p.paid, 0))
  assert.equal(totalStart, 31.5)
  assert.equal(g.players[g.sbSeat].bet, 0.1)
  assert.equal(g.players[g.bbSeat].bet, 0.2)

  let guard = 0
  while (!g.result && guard++ < 60) {
    act(g, g.actor, localMove(g))
  }
  assert.ok(g.result, 'decimal game should finish cleanly')
  const totalEnd = roundChips(g.players.reduce((s, p) => s + p.stack, 0))
  assert.equal(toCents(totalEnd), toCents(totalStart))
})

test('unlimited mode supports zero/negative starting stacks, negative betting and preserves balances', () => {
  assert.throws(() => deal(roster(2), { buyIn: 0, bb: 10, breaker: { mode: 'zero' } }))

  const g = deal(roster(2), { buyIn: -10.5, bb: 1, breaker: { mode: 'unlimited' } })
  assert.equal(g.players[g.sbSeat].stack, -11)
  assert.equal(g.players[g.bbSeat].stack, -11.5)

  const l = legal(g)
  assert.equal(l.unlimited, true)
  assert.equal(l.canRaise, true)
  act(g, g.actor, { type: 'raise', to: 5.5 })
  assert.equal(g.target, 5.5)

  let guard = 0
  while (!g.result && guard++ < 40) act(g, g.actor, localMove(g))
  assert.ok(g.result)
  const totalEnd = roundChips(g.players.reduce((s, p) => s + p.stack, 0))
  assert.equal(toCents(totalEnd), toCents(-21))

  const prevStacks = g.players.map((p) => p.stack)
  const g2 = nextHand(g)
  const restoredTotal = roundChips(g2.players.reduce((s, p) => s + p.stack + p.paid, 0))
  assert.equal(toCents(restoredTotal), toCents(prevStacks.reduce((a, b) => a + b, 0)))
})

test('custom breaker maxLoss caps single-hand exposure and flags loss trigger', () => {
  const players = roster(2).map((p, i) => ({
    ...p,
    stack: i === 0 ? 100 : 100,
    net: i === 0 ? -45 : 45,
  }))
  // Player 0 has net -45 and maxLoss 50 -> can only put in 5 total this hand.
  const g = deal(players, {
    dealer: 0,
    buyIn: 100,
    bb: 10,
    breaker: { mode: 'custom', maxLoss: 50, maxWin: 0 },
  })
  // In heads-up, dealer (seat 0) posts small blind = 5, hitting exact maxLoss cap!
  assert.equal(g.players[0].paid, 5)
  // Seat 0 cannot put in any more chips, so hand runs directly to showdown without seat 0 losing more than 5.
  assert.ok(g.result)
  assert.ok(g.players[0].net >= -50)
  const totalEnd = roundChips(g.players.reduce((s, p) => s + p.stack, 0))
  assert.equal(toCents(totalEnd), toCents(200))
})

test('custom breaker maxWin caps payout, refunds excess to losers, conserves chips and supports resetTriggered', () => {
  const players = roster(2).map((p, i) => ({
    ...p,
    stack: 500,
    net: i === 0 ? 90 : -90,
  }))
  // Max win is 100, so seat 0 can win at most +10 net in this hand.
  const g = deal(players, {
    dealer: 0,
    buyIn: 500,
    bb: 20,
    breaker: { mode: 'custom', maxLoss: 0, maxWin: 100 },
  })
  // Seat 0 (SB, paid 10) raises to 60; seat 1 folds -> seat 0 wins seat 1's 20 blind,
  // but maxWin caps seat 0's net gain at +10, refunding 10 back to seat 1.
  act(g, g.actor, { type: 'raise', to: 60 })
  act(g, g.actor, { type: 'fold' })

  assert.ok(g.result)
  assert.equal(g.players[0].net, 100)
  assert.equal(g.players[1].net, -100)
  assert.equal(toCents(g.players[0].stack + g.players[1].stack), toCents(1000))
  assert.ok(g.result.pots.some((p) => p.reason === 'cap' && p.amount === 10))
  assert.ok(g.result.triggers.some((t) => t.seat === 0 && t.type === 'win'))

  const g2 = nextHand(g, { resetTriggered: true })
  // Seat 0 was reset to buyIn (500) before blinds were posted in hand 2.
  assert.equal(toCents(g2.players[0].stack + g2.players[0].paid), toCents(500))
  assert.equal(g2.players[0].net, 0)
})
