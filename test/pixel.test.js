import test from 'node:test'
import assert from 'node:assert/strict'
import { NAME_TEMPLATES } from '../src/names.js'
import { CHARACTER_SPECS, pixelAvatar } from '../src/pixel.js'

test('every name in NAME_TEMPLATES has a matching entry in CHARACTER_SPECS', () => {
  for (const tpl of NAME_TEMPLATES) {
    for (const name of tpl.names) {
      assert.ok(
        Object.hasOwn(CHARACTER_SPECS, name),
        `missing pixel spec for ${tpl.id}:${name}`
      )
    }
  }
})

test('pixelAvatar returns crisp 16x16 SVG, deterministic per name, distinct across characters', () => {
  const gojo = pixelAvatar('五条悟')
  const naruto = pixelAvatar('漩涡鸣人')
  const luffy = pixelAvatar('路飞')

  for (const svg of [gojo, naruto, luffy]) {
    assert.ok(svg.includes('crispEdges'))
    assert.ok(svg.includes('viewBox="0 0 16 16"'))
    assert.ok(svg.length < 6000, `SVG too large: ${svg.length} bytes`)
  }
  assert.equal(gojo, pixelAvatar('五条悟'))
  assert.notEqual(gojo, naruto)
  assert.notEqual(gojo, luffy)
  assert.notEqual(naruto, luffy)
})

test('unknown names generate deterministic distinct fallback avatars and escape HTML', () => {
  const p1 = pixelAvatar('玩家')
  const p2 = pixelAvatar('Alice')
  assert.equal(p1, pixelAvatar('玩家'))
  assert.notEqual(p1, p2)

  const xss = pixelAvatar('<b>')
  assert.ok(!xss.includes('<b>'), 'raw HTML tag must be escaped in aria-label')
  assert.ok(xss.includes('&lt;b&gt;头像'))
})
