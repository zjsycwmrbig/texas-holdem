import test from 'node:test'
import assert from 'node:assert/strict'
import { deal, act, legal, nextHand, view, dealOrder } from '../src/poker.js'
import { pileCounts, dealPlan, dealFrame, previewDeal } from '../src/dealer.js'
import { feed } from '../src/table.js'
import { Room } from '../src/room.js'

const roster = (size) => Array.from({ length: size }, (_, id) => ({ id, name: '玩家' + id, kind: 'human' }))
const rules = { continuous: true, tracker: true }

function finish(g, fold = false) {
  while (!g.result) act(g, g.actor, { type: fold ? 'fold' : legal(g).call ? 'call' : 'check' })
}

test('standard mode starts each hand with a fresh deck and isolated tracker', () => {
  const g = deal(roster(3), { tracker: true })
  finish(g)
  const next = nextHand(g)
  assert.equal(next.continuous, false)
  assert.equal(next.stockAtDeal, 52)
  assert.equal(next.cards.length, 46)
  assert.equal(pileCounts(next).waste, 0)
  assert.match(feed(next, 0, 3), /已见 2 张/)
})

test('reuse the exact stub through early folds and a full final hand with exactly enough cards', () => {
  let g = deal(roster(6), rules)
  const used = []
  for (const [start, remaining] of [[52, 32], [32, 20], [20, 0]]) {
    assert.equal(g.stockAtDeal, start)
    assert.equal(g.deckNumber, 1)
    finish(g, start === 32)
    used.push(...g.players.flatMap((p) => p.hole), ...g.board, ...g.burned)
    assert.equal(g.cards.length, remaining)
    assert.equal(pileCounts(view(g, 0)).stock, remaining)
    assert.equal(new Set([...used, ...g.cards]).size, 52)
    const next = nextHand(g)
    if (remaining) {
      const order = dealOrder(6, next.dealer)
      const drawn = order.map((seat, i) => next.players[seat].hole[Math.floor(i / 6)])
      assert.deepEqual([...drawn, ...next.cards], g.cards)
      const guest = view(next, 2)
      const steps = dealPlan(guest, null, dealFrame(guest, 'new'))
      const preview = previewDeal(guest, null, steps)
      assert.equal(pileCounts(preview).stock, remaining)
      assert.equal(pileCounts(preview).waste, used.length)
    } else {
      assert.match(feed(g, 0, 3), /下一手重洗/)
      assert.equal(next.deckNumber, 2)
      assert.equal(next.cards.length, 40)
      assert.match(feed(next, 0, 3), /此前已见 0 张/)
      assert.equal(pileCounts(next).waste, 0)
    }
    g = next
  }
})

test('with burns disabled, six players can play three full hands on one deck without a tracker', () => {
  let g = deal(roster(6), { burn: false, continuous: true })
  for (const left of [35, 18, 1]) {
    finish(g)
    assert.equal(g.cards.length, left)
    assert.equal(g.players.some((p) => p.priorSeen), false)
    assert.equal(g.deckNumber, 1)
    g = nextHand(g)
  }
  assert.equal(g.deckNumber, 2)
  assert.equal(g.stockAtDeal, 52)
})

test('per-seat memory keeps only private cards, boards and revealed opponents on reconnect', () => {
  const host = new Room({ repoId: 'test/deck', name: 'Host', update() {} })
  const guest = new Room({ repoId: 'test/deck', name: 'Guest', code: '1234', update() {} })
  guest.peer.hostId = 'host'
  host.peer.broadcast = (msg) => guest.receive(msg, 'host')
  host.sync()
  assert.equal(guest.continuous, false)
  host.continuous = host.tracker = true
  host.sync()
  assert.equal(guest.continuous, true)
  const first = deal(roster(3), rules)
  act(first, 0, { type: 'fold' })
  finish(first)
  const second = nextHand(first)
  finish(second, true)
  host.game = nextHand(second)
  let delivered = false
  host.peer.sendTo = (_, msg) => {
    delivered = true
    const state = JSON.parse(JSON.stringify(msg.game))
    const expected = [...first.board, ...first.players[1].hole, ...first.players[2].hole, ...second.players[1].hole]
    assert.deepEqual(state.players[1].priorSeen, expected)
    assert.equal(state.continuous, true)
    assert.equal(state.players[0].priorSeen, undefined)
    assert.equal(state.players[2].priorSeen, undefined)
    assert.deepEqual(state.players[0].hole, [])
    assert.equal('cards' in state || 'burned' in state || 'muck' in state, false)
    assert.equal(feed(state, 1, 3), feed(host.game, 1, 3))
    assert.match(feed(state, 1, 3), /此前已见 11 张/)
    assert.match(feed(state, 1, 3), /已见 13 张/)
    assert.match(feed(host.game, 0, 3), /已见 15 张/)
  }
  host.peerMap.set('reconnected', 1)
  host.sendState('reconnected')
  assert.equal(delivered, true)
  host.close()
  guest.close()
})
