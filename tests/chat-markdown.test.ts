import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { normalizeMath } from '../lib/markdown-math'
import { mendTables } from '../lib/markdown-table'

test('math in prose, tables and display equations renders with KaTeX', async () => {
  const source = String.raw`time \(\Theta(\log n)\)

| case |
| ---- |
| \(O(\log n)\) |

\[
\frac{8 \times 4 + 10 \times 3}{7}
\]

so \[\int_1^e x \ln x\, dx\] is positive.

1. simplify
   \[
   du=\frac{1}{x}\,dx
   \]
2. substitute
   \[
   \begin{aligned}a &= b \\ &= c\end{aligned}
   \]`
  const { Streamdown } = await import('streamdown')
  const { createMathPlugin } = await import('@streamdown/math')
  const plugins = { math: createMathPlugin({ singleDollarTextMath: true }) }
  for (const mode of ['static', 'streaming'] as const) {
    const html = renderToStaticMarkup(
      createElement(Streamdown, { plugins, mode }, normalizeMath(source))
    )
    assert.equal(html.match(/class="katex"/g)?.length, 6)
    assert.match(html, /katex-display/)
    assert.match(html, /<td[^>]*>.*katex/)
    assert.match(html, /<annotation[^>]*>du=\\frac/)
    assert.match(html, /<annotation[^>]*>\\begin\{aligned\}/)
  }
})

test('literal math stays intact in code, escaped delimiters and unfinished replies', () => {
  for (const source of [
    '`\\(x\\)`',
    '~~~tex\n\\[x\\]\n~~~',
    '```tex\n\\(x\\)\n',
    '    \\[x\\]',
    String.raw`\\(x\\)`,
    String.raw`\(unfinished`,
  ])
    assert.equal(normalizeMath(source), source)
})

test('an equation inside a quote keeps its lines and gains no quote marks', () => {
  assert.equal(
    normalizeMath(String.raw`> so
> \[
> a > b \\
> c
> \]
> and \(x
> + y\) end`),
    String.raw`> so
> $$
> a > b \\
> c
> $$
> and $x + y$ end`
  )
})

test('a table whose rule row has too few or too many cells is still a table', async () => {
  const table = (rule: string) => `| a | b \\| c | d |\n${rule}\n| 1 | 2 | 3 |`
  const { Streamdown } = await import('streamdown')
  for (const rule of ['|---|---:|', '|---|---|---|---|---|', '|---|---:|---|']) {
    const html = renderToStaticMarkup(
      createElement(Streamdown, { mode: 'static' }, mendTables(table(rule)))
    )
    assert.equal(html.match(/<td/g)?.length, 3, rule)
  }
  const code = '```\n' + table('|---|---|') + '\n```'
  assert.equal(mendTables(code), code)
  const whole = table('|---|---:|---|')
  assert.equal(mendTables(whole), whole)
})
