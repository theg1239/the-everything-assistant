import assert from 'node:assert/strict'
import test from 'node:test'
import type { Fact } from '@/lib/campus/types'
import { checkPage, fillFacts, knownText, parsePage } from '@/lib/pages/page'

const facts = new Map<string, Fact>(
  [
    { name: 'os_percent', value: 72.4, about: '' },
    { name: 'os_attended', value: 21, about: '' },
    { name: 'os_total', value: 29, about: '' },
    { name: 'os_room', value: 'SJT 402', about: '' },
    { name: 'odd', value: '[free] "marks" <b>', about: '' },
  ].map(fact => [fact.name, fact])
)

test('a page written last night shows the value from this morning', () => {
  const page = 'go to {os_room}, attendance is {os_percent}%'
  const moved = new Map(facts).set('os_room', { name: 'os_room', value: 'TT 305', about: '' })
  assert.equal(fillFacts(page, facts), 'go to SJT 402, attendance is 72.4%')
  assert.equal(fillFacts(page, moved), 'go to TT 305, attendance is 72.4%')
})

test('a value cannot add links, tags or break a part', () => {
  assert.equal(fillFacts('{odd}', facts), '\\[free\\] "marks" \\<b\\>')
  const { blocks } = parsePage('<Checklist items={["read {odd}"]} />', facts)
  assert.deepEqual(blocks[0]?.kind === 'part' && blocks[0].data, {
    items: ['read [free] "marks" b'],
  })
})

test('sketch code is kept exactly and never filled', () => {
  const code = 'const {os_room} = facts // 72.4'
  const body = '```sketch height=300 alt="frames"\n' + code + '\n```\nafter'
  const { blocks } = parsePage(body, facts)
  assert.deepEqual(
    blocks.map(b => b.kind),
    ['sketch', 'markdown']
  )
  assert.equal(blocks[0]?.kind === 'sketch' && blocks[0].html, code)
  assert.deepEqual(checkPage(body, facts), [])
})

test('controls and facts share one set of names in formulas', () => {
  const body =
    '<Slider name="skip" label="skip" min={0} max={6} value={1} />\n' +
    '<Value label="os" formula="os_attended/(os_total+skip)*100" unit="%" />\n' +
    '<Chart rows={[["now","os_attended/os_total*100"]]} unit="%" />'
  assert.deepEqual(checkPage(body, facts), [])
})

test('the writer is told exactly what to fix', () => {
  const found = checkPage(
    'os is at 72.4% in {os_hall}. [read](https://evil.example)\n' +
      '<Value label="x" formula="nope*2" />\n' +
      '```sketch height=200\n<p>hi</p><script>facts.os_total + facts.os_gone</script>\n```',
    facts
  ).join('\n')
  for (const part of [
    '{os_percent}',
    '{os_hall}',
    'evil.example',
    'nope*2',
    'alt=',
    'facts.os_gone',
  ])
    assert.ok(found.includes(part), part)
  assert.ok(!found.includes('facts.os_total'))
})

test('ordinary numbers and subject matter are left to the writer', () => {
  assert.deepEqual(
    checkPage(
      '# three things\nfifo gives 9 faults with 3 frames and 10 with 4. spend 20 minutes.',
      facts
    ),
    []
  )
})

test('sentences, rows and lonely headings about a missing record are left out', () => {
  const page = [
    '# {gone_class} is first',
    'attendance is {os_percent}%',
    '- room {os_room}\n- room {gone_room}',
    '## later',
    'starts at {gone_time}',
    '## bring',
    'your notes',
    '| a |\n| - |\n| {gone_room} |',
  ].join('\n\n')
  assert.equal(
    knownText(page, facts),
    'attendance is {os_percent}%\n\n- room {os_room}\n\n## bring\n\nyour notes'
  )
})
