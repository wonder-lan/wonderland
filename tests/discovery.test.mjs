import { test } from 'node:test'
import assert from 'node:assert/strict'
import { matches, groupMatches } from '../docs/.vitepress/theme/search.js'
import { isPublic, progressAt } from '../docs/.vitepress/theme/reading.js'

const notes = [
  ['systems', '操作系统', '进程'],
  ['networks', '计算机网络', '网络分层'],
  ['distributed', '分布式计算系统', 'RPC 调用'],
  ['coa', '计算机组成原理', '指令流水线'],
  ['algorithms', '算法与数据结构', '栈'],
].map(([groupId, group, title]) => ({ id: groupId, section: 'courses', groupId, group, title }))
const index = notes.map(({ id }, i) => ({
  id,
  blocks: [
    { id: 'p-1', tag: 'p', text: '设计网站时使用 RPC 和 TCP。' },
    { id: 'h-1', tag: 'h2', text: i === 1 ? 'RPC 与 TCP' : '练习' },
    { id: 'p-2', tag: 'p', text: 'rpc 调用' },
  ],
}))
test('exact aliases scope a query without spurious substring matches', () => {
  for (const [query, id] of [
    ['计组', 'coa'],
    ['计网', 'networks'],
    ['操作系统', 'systems'],
    ['OS', 'systems'],
    ['dSa', 'algorithms'],
  ]) {
    assert.deepEqual(
      matches(notes, index, query).map((r) => r.note.id),
      [id],
    )
  }
  assert.deepEqual(
    matches(notes, index, '计网 TCP').map((r) => r.anchor),
    ['h-1', 'p-1'],
  )
  assert.deepEqual(
    matches(notes, index, 'TCP', 'systems').map((r) => r.note.id),
    ['systems'],
  )
  assert.deepEqual(matches(notes, index, '计网', 'systems'), [])
})
test('rank by best hit per note and keep every deep link when expanded', () => {
  const groups = groupMatches(matches(notes, index, 'RPC'))
  assert.deepEqual(
    groups.map(([r]) => r.note.id),
    ['distributed', 'networks', 'systems', 'coa', 'algorithms'],
  )
  assert.deepEqual(
    groups[0].map((r) => r.anchor),
    ['title', 'p-1', 'p-2'],
  )
  assert.deepEqual(
    groups[1].map((r) => r.anchor),
    ['h-1', 'p-1', 'p-2'],
  )
  assert.equal(groups[1][2].section, 'RPC 与 TCP')
  assert.equal(groups[1][2].term, 'rpc')
})
test('restricted notes do not participate in discovery or persisted history', () => {
  for (const field of ['shared', 'locked', 'unlisted']) {
    const n = { ...notes[0], [field]: true }
    assert.equal(isPublic(n), false)
    assert.deepEqual(matches([n], index, 'rpc'), [])
  }
})
test('reading progress is relative to the end of the article, including short pages and overscroll', () => {
  assert.equal(progressAt(-5, 2000, 800), 0)
  assert.equal(progressAt(600, 2000, 800), 50)
  assert.equal(progressAt(1200, 2000, 800), 100)
  assert.equal(progressAt(0, 700, 800), 100)
  assert.equal(progressAt(1190, 2000, 800), 99)
  assert.equal(progressAt(1310, 2000, 800), 100)
  assert.equal(progressAt(0, 2000, 800), 0)
})
