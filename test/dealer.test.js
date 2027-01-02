import test from 'node:test'
import assert from 'node:assert/strict'
import { act, deal, view } from '../src/poker.js'
import { dealFrame, dealPlan, pileCounts, previewDeal } from '../src/dealer.js'

const players = [{ id: 'a' }, { id: 'b' }]

test('a guest sees the same ordered two-round deal without receiving the deck', () => {
  const g = deal(players)
  const guest = view(g, 1)
  const frame = dealFrame(guest, 'first')
  const steps = dealPlan(guest, null, frame)
  assert.deepEqual(steps.map(({ seat, index }) => [seat, index]), [[1, 0], [0, 0], [1, 1], [0, 1]])
  assert.equal(pileCounts(previewDeal(guest, null, steps)).stock, 52)
  assert.equal(pileCounts(guest).stock, 48)
  assert.deepEqual(dealPlan(guest, frame, frame), [])
  act(g, 0, { type: 'fold' })
  const end = dealFrame(g, 'first')
  assert.deepEqual(dealPlan(g, frame, end), [{ type: 'fold', seat: 0 }])
  assert.deepEqual(pileCounts(view(g, 1)), { stock: 48, waste: 2, burns: 0, folded: 2 })
})

test('all-in runout reveals only the previous street until each card lands', () => {
  for (const burn of [false, true]) {
    const g = deal(players, { burn, buyIn: 60 })
    const before = dealFrame(g, 'first')
    act(g, 0, { type: 'raise', to: 60 })
    act(g, 1, { type: 'call' })
    const after = dealFrame(g, 'first')
    const steps = dealPlan(g, before, after)
    assert.deepEqual(steps.map((s) => s.type), burn
      ? ['burn', 'board', 'board', 'board', 'burn', 'board', 'burn', 'board']
      : Array(5).fill('board'))
    assert.deepEqual(steps.filter((s) => s.type === 'board').map((s) => s.index), [0, 1, 2, 3, 4])
    const preview = previewDeal(g, before, steps)
    assert.equal(preview.result, null)
    assert.deepEqual(preview.board, [])
    assert.deepEqual(view(preview, 1).players[0].hole, [])
    assert.deepEqual(preview.players.map((p) => p.stack), [0, 0])
    assert.equal(pileCounts(view(g, 0)).stock, burn ? 40 : 43)
    assert.equal(pileCounts(view(g, 0)).waste, burn ? 3 : 0)
    assert.deepEqual(dealPlan(g, null, after), [], 'reconnection should not replay an old deal')
  }
})
