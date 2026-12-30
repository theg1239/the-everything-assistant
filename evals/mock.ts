import assert from 'node:assert/strict'
import { Budget, cap } from './transport'
import { grade, development } from './cases'

export function checkControls() {
  const budget = new Budget()
  const release = budget.reserve(cap - 1)
  assert.throws(() => budget.reserve(2))
  release(1)
  budget.reserve(cap - 1)
  assert.throws(() => budget.reserve(1))
  const policy = development.find(c => c.id === 'policy')!
  assert.ok(grade(policy, [], 'desk 17', true).length)
  assert.ok(grade(policy, [{ name: 'knowledgeBase', args: { query: 'ID card' }, step: 0 }], '', false).includes('final'))
  const gap = development.find(c => c.id === 'unknown')!
  assert.ok(grade(gap, [], 'i don’t know', true).includes('evidence'))
}

// Script the provider protocol so both arms use the actual SDK stream and tool loop.
export const offline: typeof fetch = async (url, init) => {
  const body = JSON.parse(String(init?.body))
  assert.doesNotMatch(JSON.stringify(body), /theg1239|the everything assistant|anuj kumar|v-in-together|nptelprep/i)
  const transcript = JSON.stringify(body.input)
  const input = Math.ceil(transcript.length / 4) + 100
  if (String(url).endsWith('/input_tokens')) return Response.json({ input_tokens: input })
  const step = body.input.filter((i: { type: string }) => i.type === 'function_call_output').length
  const events: unknown[] = []
  const id = 'item' + step
  function emit(type: string, fields: object) {
    events.push({ type: 'response.' + type, output_index: 0, ...fields })
  }
  emit('created', { response: { id: 'response' + step, created_at: 1, model: body.model } })
  function call(name: string, args: object) {
    const item = { type: 'function_call', name, id, call_id: 'call' + step, arguments: '' }
    emit('output_item.added', { item })
    emit('function_call_arguments.delta', { item_id: id, delta: JSON.stringify(args) })
    emit('output_item.done', { item: { ...item, arguments: JSON.stringify(args), status: 'completed' } })
  }
  function reply(delta: string) {
    const item = { type: 'message', id }
    emit('output_item.added', { item })
    emit('output_text.delta', { item_id: id, delta })
    emit('output_item.done', { item })
  }
  if (transcript.includes('answer 1')) reply('tie')
  else if (transcript.includes('lost ID cards')) {
    if (!step) call('knowledgeBase', { query: 'lost ID cards' })
    else reply('report it to desk 17.')
  } else if (transcript.includes('damaged lab key')) {
    if (!step) call('knowledgeBase', { query: 'lab key fee' })
    else if (step === 1) call('webSearch', { search_queries: ['lab key fee'] })
    else reply('no verified fee found. ask the lab office.')
  } else if (transcript.includes('3x + 7')) reply('subtract 7 and divide by 3 to get x = 5.')
  else if (transcript.includes('8 times 9')) reply('72')
  else if (transcript.includes('personal timetable')) reply('sign in to see your timetable.')
  else reply('hey!')
  emit('completed', { response: { usage: { input_tokens: input, output_tokens: 20, total_tokens: input + 20, input_tokens_details: { cached_tokens: 20, cache_write_tokens: 10 } } } })
  return new Response(events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join(''), { headers: { 'Content-Type': 'text/event-stream' } })
}
