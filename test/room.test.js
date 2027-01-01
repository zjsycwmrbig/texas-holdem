import test from 'node:test'
import assert from 'node:assert/strict'
import { acceptAction, teamTotals, turn } from '../src/room.js'
import { deal, act } from '../src/poker.js'

test('room actions require the correct peer, hand and turn', () => {
  const g = deal([0,1,2,3].map(id => ({id,kind:'human',team:id%2})),{teams:true})
  const packet = {turn:turn(g),move:{type:'call'}}
  assert.ok(!acceptAction(g,1,packet))
  assert.ok(acceptAction(g,3,packet))
  act(g,3,packet.move)
  assert.ok(!acceptAction(g,0,packet))
  while (!g.result) act(g,g.actor,{type:'fold'})
  assert.deepEqual(teamTotals(g.players),[-20,20])
})
