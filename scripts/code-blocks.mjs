// Both VitePress (Shiki) and the protected Markdown renderer call this rule.
// Keep the original pre/code DOM intact for syntax highlighting and copying.
export function codeBlocks(md) {
  for (const type of ['fence', 'code_block']) {
    const render = md.renderer.rules[type]
    md.renderer.rules[type] = (tokens, index, ...args) => {
      const code = render(tokens, index, ...args)
      const { content, info } = tokens[index]
      const lines = content.replace(/\n$/, '').split('\n')
      if (lines.length < 10 && lines.every((line) => line.length <= 80)) return code
      const language = info.trim().match(/^[\w+#.-]{1,16}(?=\s|$|\{)/)?.[0] || '代码'
      return `<details class="code-fold" open>
        <summary>
          <span class="code-name">${language}</span><span>${lines.length} 行</span>
          <span class="code-toggle"><span>收起</span><span>展开</span></span>
        </summary>
        <label class="code-wrap"><input type="checkbox" checked>自动换行</label>
        ${code}
      </details>\n`
    }
  }
}
