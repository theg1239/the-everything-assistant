import assert from 'node:assert/strict'
import test from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { normalizeMath } from '../lib/markdown-math'

test('math in prose, tables and display equations renders with KaTeX', async () => {
  const source = String.raw`time \(\Theta(\log n)\)

| case |
| ---- |
| \(O(\log n)\) |

\[
\frac{8 \times 4 + 10 \times 3}{7}
\]

so \[\int_1^e x \ln x\, dx\] is positive.`
  const { Streamdown } = await import('streamdown')
  const { createMathPlugin } = await import('@streamdown/math')
  const plugins = { math: createMathPlugin({ singleDollarTextMath: true }) }
  const html = renderToStaticMarkup(
    createElement(Streamdown, { plugins, mode: 'static' }, normalizeMath(source))
  )
  assert.equal(html.match(/class="katex"/g)?.length, 4)
  assert.match(html, /katex-display/)
  assert.match(html, /<td[^>]*>.*katex/)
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
