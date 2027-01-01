import test from 'node:test'
import assert from 'node:assert/strict'
import { endpoint, official, localMove, remoteMove, context, equity } from '../src/ai.js'
import { deal, act, validMove } from '../src/poker.js'

const game = () =>
  deal([
    { id: 1, name: 'private nickname' },
    { id: 2, style: '激进' },
  ])
const config = { url: 'https://api.deepseek.com', key: 'test-only', model: 'test-model' }
const response = (move) => Response.json({ choices: [{ message: { content: JSON.stringify(move) } }] })

test('accepts base URLs, versioned paths, full endpoints and local proxies', () => {
  assert.equal(endpoint(config.url), official)
  assert.equal(endpoint(official + '/'), official)
  assert.equal(endpoint('http://127.0.0.1:11434/v1'), 'http://127.0.0.1:11434/v1/chat/completions')
  for (const url of [
    'http://example.org',
    'https://example.org?a=b',
    'https://a:b@example.org',
    'data:,test',
  ])
    assert.throws(() => endpoint(url))
})

test('model receives only public betting facts and its own private cards', async () => {
  const g = game()
  const move = await remoteMove(g, config, {
    transport: async (url, request) => {
      assert.equal(url, official)
      assert.equal(request.headers.Authorization, 'Bearer test-only')
      assert.equal(request.redirect, 'error')
      const payload = JSON.parse(request.body)
      const data = JSON.parse(payload.messages[1].content)
      assert.deepEqual(data, context(g))
      assert.deepEqual(data.hole, g.players[g.actor].hole)
      assert.equal(
        data.players.some((p) => 'hole' in p || 'name' in p),
        false
      )
      assert.equal('cards' in data, false)
      return response({ type: 'call', extra: 'ignored' })
    },
  })
  assert.deepEqual(move, { type: 'call' })
})

test('invalid JSON, illegal decisions, HTTP failures and timeout are rejected', async () => {
  const g = game()
  for (const res of [
    new Response('bad json'),
    response({ type: 'check' }),
    response({ type: 'raise', to: 1 }),
    new Response(null, { status: 403 }),
  ]) {
    await assert.rejects(remoteMove(g, config, { transport: async () => res }))
  }
  await assert.rejects(
    remoteMove(g, config, {
      timeout: 10,
      transport: (_, r) =>
        new Promise((resolve, reject) => {
          r.signal.onabort = () => reject(new Error('abort'))
        }),
    }),
    /超时/
  )
})

test('local simulation cannot see deck or opponents, and plays through showdown or folds', () => {
  const g = game()
  const before = equity(g, 0, 20, () => 0.3)
  g.players[1].hole.reverse()
  g.cards.reverse()
  assert.equal(
    before,
    equity(g, 0, 20, () => 0.3)
  )
  while (!g.result) {
    const move = localMove(g)
    assert.ok(validMove(g, move))
    act(g, g.actor, move)
  }
})
