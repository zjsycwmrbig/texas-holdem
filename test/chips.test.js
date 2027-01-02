import test from 'node:test'
import assert from 'node:assert/strict'
import { act, chipSettings, deal, nextHand, startingStacks, toCents, view } from '../src/poker.js'
import { stackTone } from '../src/table.js'
import { buyInSummary } from '../src/dialogs.js'
import { Room } from '../src/room.js'

const roster = (n) => Array.from({ length: n }, (_, id) => ({ id, kind: 'human' }))
const total = { buyInMode: 'total', buyIn: -100, breaker: { mode: 'unlimited' } }

test('auto blinds use 1% of the absolute average with a 1/2 minimum and allow manual decimals', () => {
  for (const buyIn of [-100, 0, 0.01, 150, 200]) {
    const rules = chipSettings(2, { autoBlind: true, buyIn, preset: 'aa' })
    const g = deal(roster(2), { ...rules, buyIn })
    assert.equal(g.bb, 2)
    assert.equal(g.history[0].amount, Math.min(1, Math.abs(buyIn) || 1))
    assert.equal(g.breaker.maxWin, Math.abs(buyIn) || 200)
  }
  assert.equal(chipSettings(4, { autoBlind: true, buyIn: 2000 }).bb, 20)
  assert.equal(chipSettings(4, { autoBlind: true, buyIn: -350.5 }).bb, 3.51)
  assert.equal(chipSettings(4, { autoBlind: false, buyIn: -350.5, bb: 0.2 }).bb, 0.2)
})

test('AA caps and automatic blinds follow roster changes until manually overridden', () => {
  const host = new Room({ repoId: 'test/aa', update() {} })
  host.setChipRules({ ...total, buyIn: -3000, autoBlind: true, preset: 'aa' })
  for (const size of [2, 3, 6, 2]) {
    host.roster = roster(size)
    const rules = host.lobbyState().chipRules
    assert.equal(rules.bb, 30 / size)
    assert.deepEqual(rules.breaker, { mode: 'custom', maxLoss: 3000 / size, maxWin: 3000 / size })
  }
  const manual = { ...total, bb: 7, breaker: { mode: 'custom', maxLoss: 33, maxWin: 77 } }
  host.setChipRules(manual)
  host.roster = roster(5)
  assert.deepEqual(host.lobbyState().chipRules, manual)

  // Bound per-field percentages (e.g. clicking 100% / 50%) stay tied to per-person chips across roster changes.
  host.setChipRules({
    ...total,
    buyIn: -2000,
    bb: 20,
    breaker: { mode: 'custom', maxLoss: 2000, maxWin: 1000 },
    maxLossPct: 100,
    maxWinPct: 50,
  })
  for (const size of [1, 2, 4, 5]) {
    host.roster = roster(size)
    const rules = host.lobbyState().chipRules
    assert.equal(rules.breaker.maxLoss, 2000 / size)
    assert.equal(rules.breaker.maxWin, 1000 / size)
  }
  host.close()
})

test('per-player default and exact total split at cent precision for all table sizes', () => {
  assert.deepEqual(startingStacks(3, 10.5), [10.5, 10.5, 10.5])
  assert.deepEqual(startingStacks(3, -100, 'total'), [-33.34, -33.33, -33.33])
  assert.match(buyInSummary(3, total), /首位 -33.34，其余每人 -33.33 · 合计 -100/)
  for (let size = 2; size <= 6; size++) {
    for (const amount of [-100.01, -0.01, 0, 0.02, 1, 100.03]) {
      const cents = startingStacks(size, amount, 'total').map(toCents)
      assert.equal(cents.reduce((a, b) => a + b, 0), toCents(amount))
      assert.ok(Math.max(...cents) - Math.min(...cents) <= 1)
    }
  }
  assert.throws(() => deal(roster(4), { buyInMode: 'total', buyIn: 0.03 }), /每人/)
})

test('negative balances use each seat’s starting amount across hands and guest views', () => {
  const game = deal(roster(3), total)
  assert.equal(stackTone(game.players[0]), 'flat')
  act(game, game.actor, { type: 'fold' })
  act(game, game.actor, { type: 'fold' })
  const guest = view(game, 2)
  assert.deepEqual(guest.players.map((p) => p.stack), [-33.34, -43.33, -23.33])
  assert.deepEqual(guest.players.map(stackTone), ['flat', 'loss', 'gain'])
  const next = nextHand(game)
  assert.equal(next.buyInMode, 'total')
  assert.deepEqual(next.players.map((p) => p.initialStack), [-33.34, -33.33, -33.33])
  assert.deepEqual(next.players.map((p) => toCents(p.stack + p.paid)), [-3334, -4333, -2333])
  assert.equal(stackTone({ initialStack: 100, stack: 99.99 }), 'loss')
  assert.equal(stackTone({ initialStack: 0, stack: 0.01 }), 'gain')
})

test('rebuy and breaker reset restore individual shares including odd cents', () => {
  const game = deal(roster(2), { buyInMode: 'total', buyIn: 100.01 })
  act(game, game.actor, { type: 'fold' })
  game.players[0].stack = 0
  const rebuy = nextHand(game)
  assert.equal(toCents(rebuy.players[0].stack + rebuy.players[0].paid), 5001)
  const capped = deal(roster(2), { ...total, dealer: 1, buyIn: -100.01, breaker: { mode: 'custom', maxWin: 10 } })
  act(capped, capped.actor, { type: 'fold' })
  assert.equal(capped.players[0].net, 10)
  const reset = nextHand(capped, { resetTriggered: true })
  assert.equal(toCents(reset.players[0].stack + reset.players[0].paid), -5001)
  assert.equal(reset.players[0].net, 0)
})

test('lobby broadcasts only public chip settings without refreshing the host form', () => {
  const host = new Room({ repoId: 'test/chips', update: () => assert.fail('host form refreshed') })
  const guest = new Room({ repoId: 'test/chips', code: '1234', update() {} })
  guest.peer.hostId = 'host'
  host.peer.broadcast = (msg) => guest.receive(msg, 'host')
  host.setChipRules({ ...total, bb: 0.2, unrelated: true })
  host.sync({ refresh: false })
  assert.deepEqual(guest.chipRules, {
    ...total, bb: 0.2, breaker: { mode: 'unlimited', maxLoss: 0, maxWin: 0 },
  })
  host.close()
  guest.close()
})
