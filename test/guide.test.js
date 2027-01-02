import test from 'node:test'
import assert from 'node:assert/strict'
import { act, deal, legal, pot, evaluate } from '../src/poker.js'
import { guidePage, pickCard } from '../src/guide.js'
import { coach } from '../src/table.js'

const practice = () =>
  deal(
    Array.from({ length: 5 }, (_, id) => ({ id })),
    { lesson: true }
  )

test('the guided hand follows the practice game through payout', () => {
  const g = practice()
  assert.deepEqual(g.board, [0, 1, 2].map(pickCard))
  assert.match(guidePage(2, pickCard(1)), /这是 8/)
  assert.equal(guidePage(2, pickCard(0)).match(/ paired/g).length, 2)
  assert.ok(guidePage(3, '').includes(`对手 ${legal(g).call} = ${pot(g)}`))
  assert.match(coach(g, 0, true), /跟注 40/)
  act(g, 0, { type: 'call' })
  assert.ok(guidePage(4, '').includes(`底池变成 ${pot(g)}`))
  g.players[4].hole = ['Kd', 'Qc']
  g.cards = ['3h', '6d', 'Jc', '2s']
  for (let i = 1; i <= 3; i++) act(g, i, { type: 'fold' })
  for (let i = 0; i < 4; i++) act(g, g.actor, { type: 'check' })
  for (const [seat, five] of [
    [0, 'Qs Qh As 8s 6d'],
    [4, 'Qc Qh Kd 8s 6d'],
  ]) {
    assert.equal(evaluate([...g.board, ...g.players[seat].hole]), evaluate(five.split(' ')))
  }
  assert.equal(g.players[0].net, 120)
  const result = guidePage(7, '', false)
  assert.ok(result.includes(`净赢 ${g.players[0].net}`))
  assert.match(result, /data-do="practice"/)
  assert.doesNotMatch(guidePage(7, '', true), /data-do="practice"/)
})

test('each alternative explains a legal action without sending a real game command', () => {
  const game = practice()
  const raise = guidePage(3, 'raise')
  const fold = guidePage(3, 'fold')
  act(game, 0, { type: 'raise', to: legal(game).min })
  assert.ok(raise.includes(`80 = ${pot(game)}`))
  assert.match(fold, /退出本手/)
  for (const html of [fold, raise, guidePage(3, '')]) {
    assert.doesNotMatch(html, /data-do="(call|check|raise|fold)"/)
  }
})
