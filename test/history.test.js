import test from 'node:test'
import assert from 'node:assert/strict'
import { deal, act } from '../src/poker.js'
import { buildRecord, appendHistory, summarizeHistory, MAX_HISTORY } from '../src/history.js'

function sampleRoster() {
  return [
    { id: 'me', name: '五条悟', kind: 'human', avatar: 0, team: 0 },
    { id: 'bot-1', name: '两面宿傩', kind: 'local', avatar: 1, style: '均衡', team: 1 },
    { id: 'bot-2', name: '伏黑惠', kind: 'local', avatar: 2, style: '稳健', team: 0 },
  ]
}

test('buildRecord hides unshown opponent cards and records net delta accurately', () => {
  const g = deal(sampleRoster(), { number: 3, bb: 20 })
  assert.equal(buildRecord(g, 0, null), null)
  // Everyone folds to the last player so no showdown occurs.
  while (!g.result) act(g, g.actor, { type: 'fold' })

  const rec = buildRecord(g, 0, null, 1700000000000)
  assert.ok(rec)
  assert.equal(rec.handNumber, 3)
  assert.equal(rec.showdown, false)
  assert.equal(rec.myHole.length, 2)
  assert.equal(rec.delta, rec.payout - rec.paid)
  for (const p of rec.players) {
    if (!p.isMe) assert.deepEqual(p.hole, [], 'unshown opponent hole cards must not be stored')
  }
})

test('appendHistory caps length and summarizeHistory computes totals', () => {
  let list = []
  for (let i = 0; i < MAX_HISTORY + 15; i++) {
    list = appendHistory(list, {
      id: 'rec-' + i,
      ts: 1700000000000 + i,
      delta: i % 2 === 0 ? 100 : -40,
      pot: 200,
      players: [],
    })
  }
  assert.equal(list.length, MAX_HISTORY)
  assert.equal(list[0].id, 'rec-' + (MAX_HISTORY + 14))

  const stats = summarizeHistory(list)
  assert.equal(stats.total, MAX_HISTORY)
  assert.equal(stats.wins, 50)
  assert.equal(stats.losses, 50)
  assert.equal(stats.winRate, 50)
  assert.equal(stats.net, 50 * 100 - 50 * 40)
})
