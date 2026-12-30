import assert from 'node:assert/strict'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { Ask } from '../components/answer-parts'
import { parseAnswer } from '../lib/answers/parse'

const runtime = { id: 'test', inputs: new Map<string, number>(), change: () => {} }
test('Ask sends only its visible text, and is absent without a send handler', () => {
  const sent: string[] = []
  const data = { text: 'compare A & B' }
  const button = Ask({ ...runtime, data, ask: q => sent.push(q) })
  assert.ok(button)
  assert.equal(button.props.children, data.text)
  button.props.onClick()
  assert.deepEqual(sent, [data.text])
  assert.equal(Ask({ ...runtime, data }), null)
})

test('render controls with the current inputs as later text arrives', () => {
  const source =
    '<Slider name="x" label="missed" value={1} />\n<Value label="percent" formula="100-x" unit="%" />'
  const edits = new Map([['x', 4]])
  for (const suffix of ['', '\nmore', '\nmore text\n<Ask>another?</Ask>']) {
    const { inputs, blocks } = parseAnswer(source + suffix)
    const html = blocks
      .map(b =>
        b.kind === 'part'
          ? renderToStaticMarkup(b.render({ ...runtime, inputs: new Map([...inputs, ...edits]) }))
          : b.text
      )
      .join('')
    assert.match(html, /value="4"/)
    assert.match(html, /96%/)
    assert.doesNotMatch(html, /another/)
  }
})

test('render labels as text even when they contain HTML', () => {
  const { blocks } = parseAnswer('<Checklist items={["<img src=x onerror=alert(1)>"]} />')
  const first = blocks[0]
  assert.ok(first?.kind === 'part')
  assert.match(renderToStaticMarkup(first.render(runtime)), /&lt;img/)
})
