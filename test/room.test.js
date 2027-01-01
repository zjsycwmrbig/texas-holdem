import test from 'node:test'
import assert from 'node:assert/strict'
import { acceptAction, teamTotals, turn } from '../src/room.js'
import { deal, act } from '../src/poker.js'

test('room actions require the correct peer, hand and turn', () => {
  const g = deal(
    [0, 1, 2, 3].map((id) => ({ id, kind: 'human', team: id % 2 })),
    { teams: true }
  )
  const packet = { turn: turn(g), move: { type: 'call' } }
  assert.ok(!acceptAction(g, 1, packet))
  assert.ok(acceptAction(g, 3, packet))
  act(g, 3, packet.move)
  assert.ok(!acceptAction(g, 0, packet))
  while (!g.result) act(g, g.actor, { type: 'fold' })
  assert.deepEqual(teamTotals(g.players), [-20, 20])
})

test('room sends each peer a personalized snapshot and denies a late arrival', async () => {
  const { Room } = await import('../src/room.js')
  const room = new Room({ repoId: 'test/poker', update() {}, name: 'Host' })
  const sent = new Map()
  room.peer.sendTo = (id, message) => sent.set(id, JSON.parse(JSON.stringify(message)))
  room.peer.getPeerIds = () => ['guest1', 'guest2', 'late']
  for (const id of ['guest1', 'guest2']) room.receive({ type: 'hello', name: id }, id)
  room.game = deal(room.roster)
  room.receive({ type: 'hello', name: 'late' }, 'late')
  room.sync()
  assert.equal(sent.get('late').type, 'deny')
  for (const id of ['guest1', 'guest2']) {
    const state = sent.get(id).game
    assert.equal('cards' in state, false)
    assert.deepEqual(
      state.players.flatMap((p) => p.hole),
      room.game.players.find((p) => p.id === id).hole
    )
    for (const p of state.players) assert.equal(p.hole.length, p.id === id ? 2 : 0)
  }
  room.close()
})
