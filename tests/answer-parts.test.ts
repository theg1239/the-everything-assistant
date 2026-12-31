import { createElement } from 'react'
import InteractiveAnswer from '../components/interactive-answer'
import assert from 'node:assert/strict'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { registry } from '../lib/answers/registry'
import { Ask } from '../components/answer-parts'
import { answerText, parseAnswer } from '../lib/answers/parse'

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

test('a check on old advice shows only to someone who can answer, and never as copied text', () => {
  const source = 'about ₹250.\n<StillTrue claim="a taxi to katpadi costs about ₹250" />'
  const part = parseAnswer(source).blocks[1]
  assert.ok(part?.kind === 'part')
  assert.equal(renderToStaticMarkup(part.render(runtime)), '')
  assert.ok(part.render({ ...runtime, ask: () => {} }))
  assert.equal(answerText(source), 'about ₹250.')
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

test('Result moves just one matching card and never duplicates an automatic one', () => {
  function transcript(content: string) {
    return renderToStaticMarkup(
      createElement(InteractiveAnswer, {
        id: 'a',
        segments: [
          {
            type: 'tools',
            toolCalls: [
              { toolCallId: 'a', toolName: 'getMessMenu', state: 'result' },
              { toolCallId: 'b', toolName: 'findPastPapers', state: 'result' },
            ],
          },
          { type: 'text', content },
        ],
        render: segment => segment.toolCalls?.map(t => t.toolName).join('') ?? segment.content,
      })
    )
      .replace(/<[^>]+>/g, '')
      .replace(/\s/g, '')
  }
  const result = '<Result tool="getMessMenu" />'
  assert.equal(
    transcript('start\n' + result + '\n' + result + '\nend'),
    'findPastPapersstartgetMessMenuend'
  )
  assert.equal(transcript('start\n<Result tool="unknown" />'), 'getMessMenufindPastPapersstart')
  assert.equal(transcript('start'), 'getMessMenufindPastPapersstart')
})

test('a completed quiz shows the score before try again', () => {
  const first = registry.Quiz.parse({
    items: [
      ['one?', ['a', 'b'], 0, 'a'],
      ['two?', ['c', 'd'], 1, 'd'],
    ],
  })
  assert.ok(first)
  const quiz = {
    items: first.data.items,
    answers: { 'one?': 'a', 'two?': 'c' },
    save: () => {},
  }
  const html = renderToStaticMarkup(first.render({ ...runtime, quiz }))
  assert.match(html, /1\/2.*try again/)
})
