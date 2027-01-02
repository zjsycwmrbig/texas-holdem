import test from 'node:test'
import assert from 'node:assert/strict'
import { TITLE_RULES, TITLE_TIERS } from '../src/titles.config.js'
import { analyzeHand, evaluateTitle, buildDemoScene, isWeakPreflopHole } from '../src/titles.js'

function mockGame({ board = [], holes = [[], [], []], folded = [], paid = [0, 0, 0], payouts = [0, 0, 0], showdown = false, allIn = [], raises = 0, bb = 20 }) {
  const players = [0, 1, 2].map((i) => ({
    id: i === 0 ? 'me' : 'p' + i,
    name: ['玩家', '五条悟', '伏黑惠'][i],
    kind: i === 0 ? 'human' : 'local',
    hole: holes[i] || [],
    folded: !!folded[i],
    paid: paid[i] || 0,
    bet: 0,
    allIn: !!allIn[i],
    stack: 2000,
    net: 0,
  }))
  const winners = payouts.map((v, i) => (v > 0 ? i : -1)).filter((i) => i >= 0)
  const history = Array.from({ length: raises }, () => ({ seat: 0, street: 1, label: '加注至', amount: bb * 3 }))
  return {
    number: 5,
    bb,
    board,
    players,
    history,
    result: {
      showdown,
      payouts,
      pots: [{ amount: paid.reduce((a, b) => a + b, 0), winners: winners.length ? winners : [1], refund: false }],
      triggers: [],
    },
  }
}

test('TITLE_RULES config is complete and every demo scene builds cleanly', () => {
  const ids = new Set()
  assert.ok(TITLE_RULES.length >= 15)
  for (const r of TITLE_RULES) {
    assert.ok(!ids.has(r.id), `duplicate title id: ${r.id}`)
    ids.add(r.id)
    assert.ok(r.name && r.emblem && r.condition && r.tagline)
    assert.ok(TITLE_TIERS[r.tier], `unknown tier ${r.tier}`)
    assert.ok(r.style?.bg && r.style?.border && r.style?.fx)
    assert.equal(typeof r.match, 'function')

    const scene = buildDemoScene(r.id, '测试玩家', '五条悟')
    assert.ok(scene.game?.result)
    assert.equal(scene.verdict.rule.id, r.id)
  }
})

test('detects 赌神 on monster showdown win', () => {
  const g = mockGame({
    board: ['Ah', 'Ad', 'Ks', '7c', '2d'],
    holes: [['As', 'Kh'], ['Kd', 'Kc'], []],
    folded: [false, false, true],
    paid: [400, 400, 40],
    payouts: [840, 0, 0],
    showdown: true,
    raises: 2,
  })
  const v = evaluateTitle(g, 0)
  assert.equal(v.rule.id, 'god')
  assert.equal(v.rule.name, '赌神')
})

test('detects 赌怪 and 偷鸡王 when weak/high-card hand wins without showdown', () => {
  assert.equal(isWeakPreflopHole(['7c', '2d']), true)
  assert.equal(isWeakPreflopHole(['As', 'Ks']), false)
  assert.equal(isWeakPreflopHole(['8h', '8d']), false)

  // Big bluff win >= 3 BB -> 赌怪
  const gMonster = mockGame({
    board: ['Qs', 'Jd', '9c', '4h'],
    holes: [['7c', '2d'], [], []],
    folded: [false, true, true],
    paid: [200, 120, 80],
    payouts: [400, 0, 0],
    showdown: false,
    raises: 2,
  })
  const vMonster = evaluateTitle(gMonster, 0)
  assert.equal(vMonster.ctx.bluffWin, true)
  assert.equal(vMonster.rule.id, 'monster')
  assert.equal(vMonster.rule.name, '赌怪')

  // Small bluff win (< 3 BB, 1 raise) -> 偷鸡王
  const gBluff = mockGame({
    board: ['Kh', '9s', '5d'],
    holes: [['7d', '3c'], [], []],
    folded: [false, true, true],
    paid: [40, 20, 20],
    payouts: [80, 0, 0],
    showdown: false,
    raises: 1,
  })
  const vBluff = evaluateTitle(gBluff, 0)
  assert.equal(vBluff.ctx.bluffWin, true)
  assert.equal(vBluff.rule.id, 'bluff_king')
})

test('detects 痛失好局 strictly from locally visible showdown cards when folded hand beats winner', () => {
  const g = mockGame({
    board: ['Qs', 'Qd', '9h', '5c', '2s'],
    holes: [['Qh', '9s'], ['Ks', 'Kd'], ['Jc', '9d']],
    folded: [true, false, false],
    paid: [60, 380, 380],
    payouts: [0, 820, 0],
    showdown: true,
  })
  const v = evaluateTitle(g, 0)
  assert.equal(v.ctx.missedWin, true)
  assert.equal(v.rule.id, 'missed_win')
  assert.equal(v.rule.name, '痛失好局')
  assert.ok(v.insight.includes('葫芦'))
  assert.ok(v.insight.includes('两对'))
})

test('never peeks at hidden opponent cards when showdown is false', () => {
  const g = mockGame({
    board: ['Qs', 'Qd', '9h', '5c', '2s'],
    holes: [['Qh', '9s'], [], []], // hidden opponent cards as seen by guest view()
    folded: [true, false, true],
    paid: [60, 200, 60],
    payouts: [0, 320, 0],
    showdown: false,
  })
  const ctx = analyzeHand(g, 0)
  assert.equal(ctx.missedWin, false)
  assert.equal(ctx.foldedStrongHand, true)
  const v = evaluateTitle(g, 0)
  assert.equal(v.rule.id, 'folded_strong')
})

test('detects 精准止损, 慈善赌王, 铁头娃, 冤种爆冷 and 以弱胜强', () => {
  const goodFold = evaluateTitle(
    mockGame({
      board: ['Ks', 'Kd', 'Jh', '4s', '2c'],
      holes: [['Qd', '9d'], ['Kh', 'Kc'], ['Js', 'Jd']],
      folded: [true, false, false],
      paid: [20, 320, 320],
      payouts: [0, 660, 0],
      showdown: true,
    }),
    0
  )
  assert.equal(goodFold.rule.id, 'good_fold')

  const phil = evaluateTitle(
    mockGame({
      board: ['Ah', 'Kd', '7s', '3c', '2h'],
      holes: [['Qh', 'Jd'], ['As', 'Kc'], []],
      folded: [false, false, true],
      paid: [400, 400, 20],
      payouts: [0, 820, 0],
      showdown: true,
      allIn: [true, false, false],
    }),
    0
  )
  assert.equal(phil.rule.id, 'philanthropist')

  const badBeat = evaluateTitle(
    mockGame({
      board: ['8s', '8h', 'Kd', '4c', '2d'],
      holes: [['8c', 'Jd'], ['Kh', 'Ks'], []],
      folded: [false, false, true],
      paid: [240, 240, 40],
      payouts: [0, 520, 0],
      showdown: true,
    }),
    0
  )
  assert.equal(badBeat.rule.id, 'bad_beat')

  const underdog = evaluateTitle(
    mockGame({
      board: ['Kc', 'Qd', '8s', '4h', '2c'],
      holes: [['Ah', '7d'], ['Jd', '9d'], []],
      folded: [false, false, true],
      paid: [100, 100, 20],
      payouts: [220, 0, 0],
      showdown: true,
    }),
    0
  )
  assert.equal(underdog.rule.id, 'underdog')
})
