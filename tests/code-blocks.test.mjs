import assert from 'node:assert/strict'
import { test } from 'node:test'
import MarkdownIt from 'markdown-it'
import { anchors } from '../scripts/anchors.mjs'
const md = new MarkdownIt({ html: false }).use(anchors)

test('all fenced and indented blocks get one toolbar, regardless of length', () => {
  for (const [source, language] of [
    ['```python\ntransfer(100)\n```', 'Python'],
    ['```js{1}\n' + 'x'.repeat(81) + '\n```', 'JavaScript'],
    ['```c++\nint a;\n```', 'C++'],
    ['```\n```', '代码'],
    ['    indented', '代码'],
    ['    text\n'.repeat(10), '代码'],
  ]) {
    const html = md.render(source)
    assert.equal(html.match(/class="code-bar"/g)?.length, 1)
    assert.ok(html.includes('<span>' + language + '</span>'))
    assert.match(html, /<input type="checkbox" checked aria-label="自动换行"/)
    assert.match(html, /<button class="code-copy" type="button" aria-label="复制代码"/)
    assert.match(html, /<details class="code-fold" open>\s*<summary>.*折叠.*展开.*<\/summary>/)
  }
})

test('preserves whitespace and escaped code without changing inline code', () => {
  const html = md.render('```js\nconst x = 1\n    a < b\n```')
  assert.ok(
    html.includes('<pre><code class="language-js">const x = 1\n    a &lt; b\n</code></pre>'),
  )
  assert.doesNotMatch(md.render('行内 `code`'), /code-frame/)
})

test('controls are not part of search or annotations and code labels cannot add HTML', () => {
  const env = { wonderlandIndex: [] }
  const html = md.render('段落\n\n```<img>\n<img>\n```\n\n后文', env)
  assert.doesNotMatch(html, /<img>/)
  assert.match(html, /<span>代码<\/span>/)
  assert.deepEqual(
    env.wonderlandIndex.map((b) => b.text),
    ['段落', '后文'],
  )
})
