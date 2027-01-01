import test from 'node:test'
import assert from 'node:assert/strict'
import { NAME_TEMPLATES, TEMPLATE_OPTIONS, pickRandomName, pickUniqueNames, validTemplate } from '../src/names.js'
import { nickname } from '../src/room.js'

test('all name templates contain valid nickname-length entries including normal, jjk and naruto', () => {
  const ids = NAME_TEMPLATES.map((t) => t.id)
  assert.ok(ids.includes('normal'))
  assert.ok(ids.includes('jjk'))
  assert.ok(ids.includes('naruto'))
  assert.ok(NAME_TEMPLATES.length >= 8)
  assert.ok(TEMPLATE_OPTIONS.some(([id]) => id === 'mixed'))

  for (const tpl of NAME_TEMPLATES) {
    assert.ok(tpl.names.length >= 10, `${tpl.id} should have plenty of names`)
    for (const name of tpl.names) {
      assert.equal(nickname(name), name, `${name} should pass nickname sanitization unchanged`)
    }
  }
})

test('pickRandomName and pickUniqueNames avoid excluded names and duplicates', () => {
  assert.equal(validTemplate('jjk'), 'jjk')
  assert.equal(validTemplate('mixed'), 'mixed')
  assert.equal(validTemplate('unknown'), 'normal')

  const one = pickRandomName('jjk', ['五条悟'])
  assert.notEqual(one, '五条悟')

  const tableNames = pickUniqueNames('naruto', 5, ['漩涡鸣人'])
  assert.equal(tableNames.length, 5)
  assert.equal(new Set(tableNames).size, 5)
  assert.ok(!tableNames.includes('漩涡鸣人'))

  const mixedNames = pickUniqueNames('mixed', 6, ['五条悟'])
  assert.equal(mixedNames.length, 6)
  assert.equal(new Set(mixedNames).size, 6)
})
