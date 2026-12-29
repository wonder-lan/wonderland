const languages = new Map([
  ['py', 'Python'],
  ['python', 'Python'],
  ['js', 'JavaScript'],
  ['javascript', 'JavaScript'],
  ['ts', 'TypeScript'],
  ['typescript', 'TypeScript'],
  ['jsx', 'JSX'],
  ['tsx', 'TSX'],
  ['cpp', 'C++'],
  ['c++', 'C++'],
  ['c', 'C'],
  ['cs', 'C#'],
  ['csharp', 'C#'],
  ['sh', 'Shell'],
  ['shell', 'Shell'],
  ['bash', 'Bash'],
  ['powershell', 'PowerShell'],
  ['go', 'Go'],
  ['java', 'Java'],
  ['rust', 'Rust'],
  ['vue', 'Vue'],
  ['php', 'PHP'],
  ['sql', 'SQL'],
  ['html', 'HTML'],
  ['xml', 'XML'],
  ['css', 'CSS'],
  ['json', 'JSON'],
  ['yml', 'YAML'],
  ['yaml', 'YAML'],
  ['md', 'Markdown'],
  ['markdown', 'Markdown'],
  ['text', '纯文本'],
  ['txt', '纯文本'],
  ['plaintext', '纯文本'],
])

function languageName(info) {
  const [lang] = info.trim().split(/[\s{:=\[]/, 1)
  if (!/^[\w+#.-]{1,24}$/.test(lang)) return '代码'
  return languages.get(lang.toLowerCase()) || lang
}

// Static markup works in both VitePress pages and unlocked Markdown.
function icon(path) {
  return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
}
const code = icon('m6 7-4 5 4 5m12-10 4 5-4 5M14 6l-4 12')
const wrap = icon('M3 6h18M3 12h14a3.5 3.5 0 0 1 0 7h-4m3-3-3 3 3 3M3 19h5')
const nowrap = icon('M2 12h20m-4-4 4 4-4 4M12 2v5m0 10v5')
const copy = icon(
  'M6 8h7a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3ZM8 8V6a3 3 0 0 1 3-3h7a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3h-2',
)
const check = icon('m4 12 5 5L20 6')
const chevron = icon('m6 15 6-6 6 6')

// Keep the native disclosure separate from the controls so copying and
// changing wrap never toggle it, even when the code is collapsed.
export function codeBlocks(md) {
  for (const type of ['fence', 'code_block']) {
    const render = md.renderer.rules[type]
    md.renderer.rules[type] = (tokens, index, ...args) => {
      const language = languageName(tokens[index].info)
      const body = render(tokens, index, ...args)
      return `<div class="code-frame">
        <div class="code-bar">
          <span class="code-name">${code}<span>${language}</span></span>
          <label class="code-wrap">
            <input type="checkbox" checked aria-label="自动换行" data-tip="关闭自动换行">
            ${wrap}${nowrap}
          </label>
          <button class="code-copy" type="button" aria-label="复制代码" data-tip="复制代码">${copy}${check}</button>
        </div>
        <details class="code-fold" open>
          <summary>${chevron}<span>折叠</span><span>展开</span></summary>
          ${body}
        </details>
      </div>\n`
    }
  }
}
