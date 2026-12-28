import assert from 'node:assert/strict'
import { test } from 'node:test'
import MarkdownIt from 'markdown-it'
import { anchors } from '../scripts/anchors.mjs'
const md = new MarkdownIt({ html: false }).use(anchors)

test('fold lengthy, wide and indented code while keeping compact snippets plain', () => {
  const fenced = (source) => md.render('```js\n' + source + '\n```')
  assert.doesNotMatch(fenced('short\n'.repeat(8) + 'x'.repeat(80)), /<details/)
  assert.match(fenced('x'.repeat(81)), /1 行/)
  assert.match(md.render('    text\n'.repeat(10)), /10 行/)
  const html = fenced('const x = 1\n'.repeat(9) + '    last')
  assert.match(html, /<details class="code-fold" open>/)
  assert.match(html, /<input type="checkbox" checked>/)
  assert.match(html, /10 行/)
  assert.match(html, /<pre><code class="language-js">(?:const x = 1\n){9}    last\n<\/code>/)
})
test('controls are not part of search or annotations and code labels cannot add HTML', () => {
  const env = { wonderlandIndex: [] }
  const html = md.render('段落\n\n```<img>\n' + '<img>\n'.repeat(11) + '```\n\n后文', env)
  assert.doesNotMatch(html, /<img>/)
  assert.deepEqual(
    env.wonderlandIndex.map((b) => b.text),
    ['段落', '后文'],
  )
})
