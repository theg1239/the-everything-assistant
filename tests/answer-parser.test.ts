import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import InteractiveAnswer from '../components/interactive-answer'
import { prepareFinalMessages } from '../app/api/chat/lib/message-prep'
import { answerText, parseAnswer } from '../lib/answers/parse'

const slider = '<Slider name="missed" label="missed classes" max={6} value={1} />'
const sample = `you can miss one more.
<Columns>
${slider}
<Value label="attendance" formula="29 / (37 + missed) * 100" warn="< 75" unit="%" />
</Columns>
<Ask>show another course</Ask>
done.`
test('every streamed prefix hides unfinished tags and retains the same slider', () => {
  for (let i = 0; i <= sample.length; i++) {
    const prefix = sample.slice(0, i)
    assert.doesNotMatch(answerText(prefix), /[<>]/)
    const html = renderToStaticMarkup(
      createElement(InteractiveAnswer, {
        id: 'sample',
        segments: [{ type: 'text', content: prefix }],
        render: segment => segment.content,
      })
    )
    assert.doesNotMatch(html, /&lt;|&gt;/)
    const column = parseAnswer(prefix).blocks[1]
    if (prefix.includes(slider)) {
      assert.ok(column?.kind === 'part')
      const child = column.children[0]
      assert.ok(child?.kind === 'part')
      assert.equal(child.key, '2-Slider-missed')
    }
  }
  assert.equal(
    answerText(sample),
    'you can miss one more.\nmissed classes: 1\nattendance: 76.32%\ndone.'
  )
})
test('unknown and malformed tags stay inert and preserve surrounding prose', () => {
  const answer = `first
<Other>read me</Other>
<Slider name="x" label="bad bounds" max={-1} />
<Quiz items={notJSON} />
<Ask hidden="send something">just text</Ask>
<Slider name="constructor" label="bad name" />
<Value label="total" formula="constructor" />
last`
  assert.equal(
    answerText(answer),
    'first\nread me\nbad bounds\njust text\nbad name\ntotal: not available\nlast'
  )
  assert.equal(answerText('<Quiz items={' + '['.repeat(100000) + '} />\nok'), 'ok')
  assert.equal(
    answerText('<Choice options={["a","b"]} name="x" label="plan" __proto__={{}} />'),
    ''
  )
  assert.equal(answerText('<Ask text="hidden" />'), '')
})
test('fenced, indented and inline code stays code', () => {
  for (const fence of ['```', '~~~~', '````']) {
    const code = `${fence}jsx\n${slider}\n${fence}\n\n    <Quiz />\n\n` + '`<Ask>hi</Ask>`'
    assert.equal(answerText(code), code)
    assert.equal(parseAnswer(code).blocks.length, 1)
  }
})
test('quoted braces, comparison operators and JSON arrays are data', () => {
  assert.equal(
    answerText('<Quiz items={[["a } > b?",["yes","no"],0,"true"]]} />'),
    'a } > b?\nyes / no\nyes: true'
  )
  assert.equal(answerText('<Value label="a" formula="1 > 0 ? 2 : 3" />'), 'a: 2')
})

test('a long choice stays in the quiz and one broken question does not remove the others', () => {
  const long = 'a'.repeat(200)
  assert.match(answerText(`<Quiz items={[["q",["${long}","no"],0,"why"]]} />`), new RegExp(long))
  const mixed = answerText('<Quiz items={[["good",["a","b"],1,"why"],["bad",["only"],0,"x"]]} />')
  assert.match(mixed, /good/)
  assert.doesNotMatch(mixed, /bad/)
})

test('a part that cannot be drawn is still readable', () => {
  assert.equal(
    answerText('<Steps items={[["first","read"],["second",""]]} />'),
    'first\nread\n\nsecond\n'.trim()
  )
})

test('suggested questions do not enter clipboard text or model history', () => {
  assert.equal(answerText('answer\n<Ask>not yet asked</Ask>'), 'answer')
  assert.equal(answerText('answer\n<Ask>send\u200b hidden</Ask>'), 'answer')
})

test('only assistant history is flattened and the stored text stays unchanged', async () => {
  const messages = [
    { id: 'u', role: 'user' as const, content: slider },
    { id: 'a', role: 'assistant' as const, content: sample },
  ]
  const history = await prepareFinalMessages(messages)
  assert.deepEqual(history[0]?.content, [{ type: 'text', text: slider }])
  assert.deepEqual(history[1]?.content, [{ type: 'text', text: answerText(sample) }])
  assert.equal(messages[1]?.content, sample)
})
