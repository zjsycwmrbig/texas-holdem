import test from 'node:test'
import assert from 'node:assert/strict'
import { act, bestFive, deal, legal, nextHand } from '../src/poker.js'
import { bestCardsHtml, settlementNotice } from '../src/table.js'
import { formatBreakerBill, historyDetail, settlementOverlayHtml, summary } from '../src/dialogs.js'
import { buildRecord } from '../src/history.js'
import { evaluateTitle } from '../src/titles.js'

function highlighted(html) {
  return [...html.matchAll(/<span class="playing face [^"]*hand-highlight[^"]*" role="img" aria-label="([^"]+)"/g)]
    .map((m) => m[1])
}

test('best five highlights the made hand and keeps kickers visible for all ten categories', () => {
  for (const [cards, expected] of [
    ['2h Kc As 4s 8d', '黑桃A'],
    ['As 4h 4s Kd 7h', '红桃4 黑桃4'],
    ['As 9c Ah Kd 9s 4h 2c', '黑桃A 红桃A 梅花9 黑桃9'],
    ['8c 3h Ad 3s 8h Ks Kc', '黑桃K 梅花K 梅花8 红桃8'],
    ['As 4h 4s Kd 4c', '红桃4 黑桃4 梅花4'],
    ['Ad 2s 3h 4c 5d Kh Qs', '方块5 梅花4 红桃3 黑桃2 方块A'],
    ['Ah Kh 9h 7h 4h', '红桃A 红桃K 红桃9 红桃7 红桃4'],
    ['4h 4s 4c 2h 2d 2s Ah', '红桃4 黑桃4 梅花4 红桃2 方块2'],
    ['As 4h 4s 4d 4c', '红桃4 黑桃4 方块4 梅花4'],
    ['9h 8h 7h 6h 5h', '红桃9 红桃8 红桃7 红桃6 红桃5'],
    ['As Ks Qs Js Ts', '黑桃A 黑桃K 黑桃Q 黑桃J 黑桃10'],
  ]) {
    const html = bestCardsHtml(bestFive(cards.split(' ')), true)
    assert.equal(html.match(/anim-flip/g).length, 5, cards)
    assert.deepEqual(highlighted(html), expected.split(' '), cards)
  }
})

function headsUp() {
  const g = deal([{ id: 'a', name: '甲' }, { id: 'b', name: '乙' }])
  g.players[0].hole = ['As', '3c']
  g.players[1].hole = ['Kd', '4s']
  g.cards = ['7s', 'Qh', '9s', '2d', 'Tc', 'Qc', '5c', '9h']
  return g
}

test('stop loss and win cap show full chip ledger, copyable bill, and continue-unlimited button', () => {
  const g = headsUp()
  g.breaker = { mode: 'custom', maxWin: 10, maxLoss: 10 }
  act(g, 0, { type: 'fold' })
  const guest = { host: false }
  for (const html of [
    settlementOverlayHtml(g, 1, guest, evaluateTitle(g, 1)),
    summary(g, g.players[1], guest),
  ]) {
    assert.match(html, /触发熔断 · 牌局暂停/)
    assert.match(html, /甲<\/b> 累计净亏 10 · 止损线 10/)
    assert.match(html, /乙（你）<\/b> 累计净赢 10 · 止盈线 10/)
    assert.match(html, /全员筹码账单/)
    assert.match(html, /data-do="copyBill"/)
    assert.match(html, /1,990/)
    assert.match(html, /2,010/)
    assert.ok(html.indexOf('等待房主操作') < html.indexOf('title-banner'))
    assert.doesNotMatch(html, /data-do="next/)
  }
  const host = settlementOverlayHtml(g, 0, { host: true }, evaluateTitle(g, 0))
  assert.match(host, /data-do="nextContinueFromOverlay">继续玩<\/button>/)
  assert.doesNotMatch(host, /重置并继续|等待房主|data-do="nextFromOverlay"/)

  // Copyable bill contains full table balances and respects hidden cards when folded before showdown.
  const bill = formatBreakerBill(g, { code: '1549' }, 0)
  assert.match(bill, /好友房间 1549/)
  assert.match(bill, /甲：当前 1,990｜开局 2,000｜累计 -10｜本手 -10（弃牌） \[止损熔断\]/)
  assert.match(bill, /乙：当前 2,010｜开局 2,000｜累计 \+10｜本手 \+10（未亮牌） \[止盈熔断\]/)

  // Continuing after breaker preserves all stacks/net and switches automatically to unlimited mode.
  const cont = nextHand(g, { continueUnlimited: true })
  assert.deepEqual(cont.breaker, { mode: 'unlimited', maxLoss: 0, maxWin: 0 })
  assert.deepEqual(cont.players.map((p) => p.net), [-10, 10])
  assert.deepEqual(cont.players.map((p) => p.stack + p.paid), [1990, 2010])
})

test('automatic chip refill and ordinary hand endings never announce a stopped game', () => {
  const g = headsUp()
  act(g, 0, { type: 'fold' })
  assert.match(settlementNotice(g, 0), /本手结束 · 其余玩家弃牌/)
  g.players[0].stack = 0
  const html = summary(g, g.players[0])
  assert.match(html, /筹码归零 · 本手结束/)
  assert.match(html, /自动补至 2,000/)
  assert.doesNotMatch(html, /牌局暂停/)
})

test('two pairs on the board get four highlights per player even when a hole card wins the pot', () => {
  const g = headsUp()
  while (!g.result) act(g, g.actor, { type: legal(g).call ? 'call' : 'check' })
  assert.deepEqual(g.result.pots[0].winners, [0])
  const pairs = ['红桃Q', '梅花Q', '黑桃9', '红桃9']
  const overlay = settlementOverlayHtml(g, 1, null, evaluateTitle(g, 1))
  assert.deepEqual(highlighted(overlay), [...pairs, ...pairs, ...pairs])
  assert.match(overlay, /aria-label="黑桃A"/)
  assert.match(overlay, /aria-label="方块K"/)
  const rows = [...pairs, ...pairs]
  assert.deepEqual(highlighted(summary(g, g.players[1])), rows)
  const record = buildRecord(g, 1, null)
  assert.deepEqual(highlighted(historyDetail(record)), rows)
  delete record.players[0].bestCards
  assert.deepEqual(highlighted(historyDetail(record)), rows)
})

test('a fold before showdown leaves the unseen winner’s cards hidden', () => {
  const g = headsUp()
  act(g, 0, { type: 'fold' })
  for (const html of [
    settlementOverlayHtml(g, 0, null, evaluateTitle(g, 0)),
    summary(g, g.players[0]),
    historyDetail(buildRecord(g, 0, null)),
  ]) {
    assert.deepEqual(highlighted(html), [])
    assert.doesNotMatch(html, /aria-label="(方块K|黑桃4)"/)
  }
})
