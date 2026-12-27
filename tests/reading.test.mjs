import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prioritizeThreads } from '../docs/.vitepress/theme/selection.js'

test('visible discussions follow document order without changing the full list', () => {
  const threads = Object.freeze([
    { id: 'later' },
    { id: 'edited' },
    { id: 'first' },
    { id: 'other' },
  ])
  const ranked = prioritizeThreads(threads, new Set(['first', 'later']))
  assert.deepEqual(ranked, [threads[2], threads[0], threads[1], threads[3]])
  assert.equal(prioritizeThreads(threads, new Set()), threads)
})

test('a deleted highlight cannot revive a thread during a sync', () => {
  const threads = [{ id: 'outside' }, { id: 'current' }]
  const visible = new Set(['deleted', 'current'])
  assert.deepEqual(prioritizeThreads(threads, visible), [threads[1], threads[0]])
  assert.deepEqual(prioritizeThreads([], visible), [])
})
