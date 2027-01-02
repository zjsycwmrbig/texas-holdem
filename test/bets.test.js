import test from 'node:test'
import assert from 'node:assert/strict'
import { act, deal, nextHand, pot, toCents, view } from '../src/poker.js'
import { betBadge, betControls, betHistory, raiseLabel } from '../src/table.js'

const players = ['甲', '乙', '丙'].map((name, id) => ({ id, name, kind: 'human' }))

test('negative stacks: fold shows loss, single raise button adapts to all-in and no separate shove button exists', () => {
  const g = deal(players.slice(0, 2), { buyIn: -150, bb: 20, breaker: { mode: 'custom', maxLoss: 40.2 } })
  const html = betControls(view(g, 0))
  assert.match(html, /id="range".*min="40" max="40.2" step="0.01"/)
  assert.match(html, /弃牌<small>损失 10<\/small>/)
  assert.match(html, /跟注<small>投入 10<\/small>/)
  assert.match(html, /<span id="raiseVerb">加注<\/span><small id="amount">投入 30<\/small>/)
  assert.doesNotMatch(html, /data-do="maximum"/)
  assert.equal(raiseLabel(g, 40), '加注')
  assert.equal(raiseLabel(g, 40.2), '梭哈')
  act(g, 0, { type: 'raise', to: 40.15 })
  assert.equal(g.players[0].paid, 40.15)
  const onlyAllInHtml = betControls(g)
  assert.doesNotMatch(onlyAllInHtml, /id="range"/)
  assert.match(onlyAllInHtml, /仅可梭哈加注/)
  assert.match(onlyAllInHtml, /弃牌<small>损失 20<\/small>/)
  assert.match(onlyAllInHtml, /<span id="raiseVerb">梭哈<\/span><small id="amount">投入 20.2<\/small>/)
  assert.doesNotMatch(onlyAllInHtml, /data-do="maximum"/)
  act(g, 1, { type: 'raise', to: 40.2 })
  assert.match(betControls(g), /梭哈跟注<small>投入 0.05<\/small>/)
  assert.match(betControls(g), /弃牌<small>损失 40.15<\/small>/)
  assert.doesNotMatch(betControls(g), /data-do="raise"/)
})

test('fold shows zero loss before posting chips and uncapped losses use 本轮最大 at slider max', () => {
  for (const breaker of [{ mode: 'unlimited' }, { mode: 'custom', maxWin: 10 }]) {
    const g = deal(players, { buyIn: -300, breaker })
    const html = betControls(g)
    assert.match(html, /弃牌<small>无损失<\/small>/)
    assert.doesNotMatch(html, /data-do="maximum"|梭哈|全下|满池/)
    assert.equal(raiseLabel(g, 40), '加注')
    assert.equal(raiseLabel(g, 999999), '本轮最大')
  }
})

function checkTotals(g) {
  let total = 0
  for (const [i, p] of g.players.entries()) {
    const paid = betHistory(g.history, i).reduce((sum, b) => sum + toCents(b.added), 0)
    assert.equal(paid, toCents(p.paid))
    total += paid
  }
  assert.equal(total, toCents(pot(g)))
}

test('bets stay visible at zero, across streets and after folding, then reset on the next hand', () => {
  const g = deal(players)
  assert.match(betBadge(g, 0), /已投入 0"/)
  act(g, 0, { type: 'call' })
  act(g, 1, { type: 'call' })
  act(g, 2, { type: 'check' })
  assert.equal(g.players[1].bet, 0)
  assert.match(betBadge(g, 1), /已投入 20"/)
  act(g, 1, { type: 'raise', to: 40 })
  act(g, 2, { type: 'fold' })
  act(g, 0, { type: 'fold' })
  assert.match(betBadge(g, 2), /已投入 20"/)
  assert.match(betBadge(view(g, 2), 1), /已投入 60"/)
  assert.deepEqual(betHistory(g.history, 1), [
    { street: 0, label: '小盲', added: 10 },
    { street: 0, label: '跟注', added: 10 },
    { street: 1, label: '下注', added: 40 },
  ])
  checkTotals(g)
  const next = nextHand(g)
  assert.match(betBadge(next, 1), /已投入 0"/)
  assert.deepEqual(betHistory(next.history, 1), [])
  checkTotals(next)
})

test('re-raises and all-ins show only newly contributed chips including fractional blinds', () => {
  const g = deal([{ ...players[0], stack: 1.55 }, { ...players[1], stack: 1.35 }], { bb: 0.1 })
  act(g, 0, { type: 'raise', to: 0.4 })
  act(g, 1, { type: 'raise', to: 0.8 })
  act(g, 0, { type: 'raise', to: 1.55 })
  act(g, 1, { type: 'call' })
  assert.deepEqual(betHistory(g.history, 0).map((b) => b.added), [0.05, 0.35, 1.15])
  assert.deepEqual(betHistory(g.history, 1).map((b) => b.added), [0.1, 0.7, 0.55])
  assert.match(betBadge(g, 0), /全下<b>\+1\.15<\/b>/)
  checkTotals(g)
})
