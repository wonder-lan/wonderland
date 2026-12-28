import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canShare, shareData } from '../docs/.vitepress/theme/share.js'

const note = { title: '复习小结', url: '/courses/security/exam-2026.html' }
test('share the canonical article, without search or login context', () => {
  for (const path of [
    note.url,
    '/research/papers/2026/review.html',
    '/essays/journal/offline-review-88.html',
  ]) {
    assert.deepEqual(shareData({ ...note, url: path + '?code=test#reading-position' }), {
      title: note.title,
      url: 'https://wonder-lan.github.io' + path,
    })
  }
})

test('never offer links to hidden, protected or non-article pages', () => {
  for (const flag of ['unlisted', 'locked', 'shared']) {
    assert.equal(shareData({ ...note, [flag]: true }), null)
  }
  for (const url of [
    undefined,
    '/read/?n=token',
    '//elsewhere.test/x.html',
    '/courses/',
    '/courses/demo/../article.html',
  ]) {
    assert.equal(shareData({ ...note, url }), null)
  }
})

test('only offer native sharing when the browser accepts the article data', () => {
  const data = shareData(note)
  const nav = {
    share() {
      assert.fail('sharing requires a user click')
    },
  }
  assert.equal(canShare({}, data), false)
  assert.equal(canShare(nav, null), false)
  assert.equal(canShare(nav, data), true)
  assert.equal(canShare({ ...nav, canShare: (payload) => payload === data }, data), true)
  assert.equal(canShare({ ...nav, canShare: () => false }, data), false)
  assert.equal(
    canShare(
      {
        ...nav,
        canShare() {
          throw new Error()
        },
      },
      data,
    ),
    false,
  )
})
