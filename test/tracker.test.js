import test from 'node:test'
import assert from 'node:assert/strict'
import { act, deal, legal, nextHand, view } from '../src/poker.js'
import { Room } from '../src/room.js'
import { feed } from '../src/table.js'

const players = ['甲', '乙', '丙'].map((name, id) => ({ id, name, kind: 'human' }))

test('burn and tracker are independent, shared by the room and preserved between hands', () => {
  const config = { repoId: 'test/rules', update() {}, name: 'Host' }
  const host = new Room(config)
  const guest = new Room({ ...config, name: 'Guest', code: '1234' })
  guest.peer.hostId = 'host'
  host.peer.broadcast = (data) => guest.receive(data, 'host')
  host.sync()
  assert.equal(guest.burn, true)
  assert.equal(guest.tracker, false)
  host.burn = false
  host.tracker = true
  host.sync()
  assert.equal(guest.burn, false)
  assert.equal(guest.tracker, true)
  const g = deal(players, { burn: host.burn, tracker: host.tracker })
  const top = g.cards.slice(0, 5)
  while (!g.result) act(g, g.actor, { type: legal(g).call ? 'call' : 'check' })
  assert.deepEqual(g.board, top)
  assert.deepEqual(g.burned, [])
  const next = nextHand(g)
  assert.equal(next.burn, false)
  assert.equal(view(next, 1).tracker, true)
  assert.match(feed(next, 1, 3), /已见 2 张/)
  host.close()
  guest.close()
})

test('tracker only marks locally visible cards including after showdown', () => {
  const g = deal(players, { tracker: true })
  assert.equal(g.burn, true)
  act(g, 0, { type: 'fold' })
  act(g, 1, { type: 'call' })
  act(g, 2, { type: 'check' })
  const html = feed(g, 1, 3)
  assert.equal(html, feed(view(g, 1), 1, 3))
  assert.equal(html.match(/class="tracker-cell /g).length, 52)
  assert.match(html, /已见 5 张/)
  while (!g.result) act(g, g.actor, { type: 'check' })
  assert.equal(feed(g, 1, 3), feed(view(g, 1), 1, 3))
  assert.match(feed(g, 1, 3), /已见 9 张/)
  assert.match(feed(g, 0, 3), /已见 11 张/)
  assert.doesNotMatch(feed(deal(players), 0, 3), /tracker-cell/)
})
