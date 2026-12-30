// Only for a disposable loopback Worker with fake credentials and outbound requests blocked.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { once } from 'node:events'
import pg from 'pg'

const [web, model, sql] = process.argv.slice(2)
assert.ok([web, model, sql].every(port => /^\d+$/.test(port)))
const url = `http://127.0.0.1:${web}/api/chat`
const db = new pg.Client({
  host: '127.0.0.1',
  port: Number(sql),
  user: 'root',
  database: 'defaultdb',
  ssl: false,
})
await db.connect()
const root = randomUUID()
async function fixture() {
  const id = randomUUID()
  const token = 'fixture-' + id
  await db.query('INSERT INTO users (id,email,name) VALUES ($1,$2,$3)', [
    id,
    id + '@example.invalid',
    'Test',
  ])
  await db.query(
    `INSERT INTO sessions (id,"sessionToken","userId",expires) VALUES ($1,$2,$1,now()+interval '1 day')`,
    [id, token]
  )
  return token
}
const session = await fixture()
const other = await fixture()
const edits = await fixture()
const chat = name => root + name
async function rows(name) {
  return (
    await db.query(
      'SELECT id, role, content, tool_invocations AS tools FROM messages WHERE "chatId"=$1 ORDER BY created_at, id',
      [chat(name)]
    )
  ).rows
}

const counts = new Map()
const closed = new Set()
const requests = []
const server = createServer(async (req, res) => {
  let raw = ''
  for await (const chunk of req) raw += chunk
  if (req.url === '/slow-search') {
    res.on('close', () => {
      if (!res.writableFinished) closed.add('toolstop')
    })
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.write('{')
    return
  }
  const body = JSON.parse(raw)
  if (!body.stream) {
    res.writeHead(500)
    return res.end()
  }
  const name = body.input.findLast(item => item.role === 'user').content[0].text
  const n = (counts.get(name) ?? 0) + 1
  if (name === 'before') {
    const saved = await rows(name)
    assert.equal(saved[0].content, name)
    assert.equal(saved[1].tools[0].result.status, 'generating')
    assert.equal(body.model, 'gpt-6.1-terra')
    assert.equal(body.prompt_cache_key, 'tea:chat')
  }
  counts.set(name, n)
  requests.push(body)
  const id = randomUUID()
  const tool =
    name === 'steps' && body.tool_choice !== 'none' && body.tools?.length
      ? ['getCampusInfo', { block: 'SJT' }]
      : ['web', 'toolstop'].includes(name) && n === 1
        ? ['webSearch', { search_queries: [name] }]
        : name === 'web' && n === 2
          ? ['webExtract', { urls: ['https://example.invalid/notice'] }]
          : null
  if ((name === 'before' && n <= 2) || (name === 'once' && n === 1)) {
    res.writeHead(503, { 'Content-Type': 'application/json' })
    return res.end(JSON.stringify({ error: { message: 'RAW_PROVIDER_ERROR' } }))
  }
  const response = {
    id: 'resp_' + id,
    created_at: 1,
    model: body.model,
    status: 'in_progress',
    output: [],
  }
  const item = tool
    ? { type: 'function_call', name: tool[0], id, call_id: 'call_' + id, arguments: '' }
    : { type: 'message', role: 'assistant', id, content: [] }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  res.on('close', () => {
    if (!res.writableFinished) closed.add(name)
  })
  let sequence_number = 0
  function emit(type, data) {
    res.write(
      'data: ' +
        JSON.stringify({
          type: 'response.' + type,
          sequence_number: sequence_number++,
          output_index: 0,
          ...data,
        }) +
        '\n\n'
    )
  }
  emit('created', { response })
  emit('output_item.added', { item })
  if (tool) {
    item.arguments = JSON.stringify(tool[1])
    emit('function_call_arguments.delta', { item_id: id, delta: item.arguments })
  } else {
    const meta = { item_id: id, content_index: 0, logprobs: [] }
    const first = name === 'empty' ? '   ' : 'partial'
    emit('output_text.delta', { ...meta, delta: first })
    if (name === 'mid') {
      await delay(150)
      return res.destroy()
    }
    if (name === 'stop') {
      await Promise.race([once(res, 'close'), delay(9000, null, { ref: false })])
      if (res.destroyed) return
    }
    if (name === 'closed') await delay(1300)
    const tail = name === 'empty' ? '' : ' answer'
    emit('output_text.delta', { ...meta, delta: tail })
    item.content = [{ type: 'output_text', text: first + tail, annotations: [] }]
  }
  item.status = 'completed'
  emit('output_item.done', { item })
  emit('completed', {
    response: {
      ...response,
      status: 'completed',
      output: [item],
      usage: {
        input_tokens: 200,
        output_tokens: 8,
        total_tokens: 208,
        input_tokens_details: { cached_tokens: 128 },
      },
    },
  })
  res.end()
})
server.listen(Number(model), '127.0.0.1')
await once(server, 'listening')

function post(body, path = '', cookie = session) {
  return fetch(url + path, {
    method: 'POST',
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json', cookie: 'next-auth.session-token=' + cookie },
  })
}
const question = (name, text = name) => ({
  id: chat(name) + '-q',
  role: 'user',
  parts: [{ type: 'text', text }],
})
const turn = name => ({ id: chat(name), messages: [question(name)] })
async function send(body) {
  const res = await post(body)
  const data = await res.text()
  assert.equal(res.status, 200, data.slice(0, 300))
  assert.doesNotMatch(data, /RAW_PROVIDER_ERROR/)
  return data
}
async function verify(name, status, expected, calls) {
  const data = await rows(name)
  assert.deepEqual(
    data.map(row => row.role),
    ['user', 'assistant']
  )
  assert.equal(data[0].content, name)
  assert.equal(data[1].content, expected)
  assert.equal(
    data[1].tools.find(tool => tool.toolName === 'chatTurn')?.result.status ?? 'complete',
    status
  )
  assert.equal(counts.get(name), calls)
  console.log(name, status, calls, 'calls', data[1].id)
  return data[1]
}

try {
  const expired = await post(turn('expired'), '', 'expired')
  assert.equal(expired.status, 401)
  assert.equal((await expired.json()).error, 'SESSION_EXPIRED')
  assert.deepEqual(await rows('expired'), [])
  console.log('expired 401')
  for (const [name, status, text, calls] of [
    ['before', 'failed', 'reply interrupted. try again.', 2],
    ['before', 'complete', 'partial answer', 3],
    ['once', 'complete', 'partial answer', 2],
    ['mid', 'failed', 'partial', 1],
    ['empty', 'failed', 'reply interrupted. try again.', 1],
    ['steps', 'complete', 'partial answer', 11],
    ['web', 'complete', 'partial answer', 3],
    ['deep', 'complete', 'partial answer', 1],
  ]) {
    const data = await send({ ...turn(name), thinkHarder: name === 'deep' })
    assert.ok(data.includes('"status":"' + status + '"'), data.slice(-600))
    const reply = await verify(name, status, text, calls)
    assert.ok(data.includes(reply.id))
    if (name === 'steps') {
      assert.equal(requests.at(-1).tools?.length ?? 0, 0)
      assert.equal(reply.tools.length, 10)
    }
    if (name === 'web') {
      assert.match(data, /"type":"source-url".*example.invalid/)
      assert.equal(data.match(/"type":"source-url"/g).length, 1)
      assert.deepEqual(
        reply.tools.map(t => t.toolName),
        ['webSearch', 'webExtract']
      )
    }
    if (name === 'deep') {
      assert.equal(requests.at(-1).model, 'gpt-6.2-sol')
      assert.equal(requests.at(-1).reasoning.effort, 'medium')
    }
  }
  for (const name of ['closed', 'stop', 'toolstop']) {
    const res = await post(turn(name), '', other)
    const reader = res.body.getReader()
    let data = ''
    while (!data.includes(name === 'toolstop' ? 'tool-input-available' : 'partial')) {
      const { done, value } = await reader.read()
      assert.ok(!done, data)
      data += new TextDecoder().decode(value)
    }
    await verify(name, 'generating', 'reply interrupted. try again.', 1)
    if (name === 'closed') {
      await reader.cancel()
      await delay(2200)
      await verify(name, 'complete', 'partial answer', 1)
    } else {
      const stop = cookie =>
        post(
          { messageId: res.headers.get('x-message-id') },
          '/' + chat(name) + '/stop',
          cookie
        ).then(r => r.json())
      assert.equal((await stop(session)).accepted, false)
      assert.equal((await stop(other)).accepted, true)
      while (!(await reader.read()).done) {}
      await verify(name, 'stopped', name === 'toolstop' ? 'stopped.' : 'partial', 1)
      assert.ok(closed.has(name), 'model request still open')
    }
  }
  const usage = await db.query('SELECT "promptTokens", meta FROM token_usage WHERE "chatId"=$1', [
    chat('steps'),
  ])
  assert.equal(usage.rowCount, 11)
  assert.ok(
    usage.rows.every(row => Number(row.promptTokens) === 200 && row.meta.cachedInputTokens === 128)
  )
  const edit = async body => {
    const response = await post(body, '', edits)
    assert.equal(response.status, 200)
    await response.text()
  }
  await edit(turn('original'))
  const first = (await rows('original'))[1]
  const duplicate = await post(turn('original'), '', edits)
  assert.equal(duplicate.status, 409)
  assert.equal((await rows('original'))[1].id, first.id)
  await edit({ id: chat('original'), messages: [question('later')] })
  assert.equal((await rows('original')).length, 4)
  await edit({ ...turn('original'), replaceFrom: first.id })
  const regenerated = await verify('original', 'complete', 'partial answer', 2)
  assert.notEqual(regenerated.id, first.id)
  await edit({
    ...turn('original'),
    messages: [question('original', 'edited')],
    replaceFrom: question('original').id,
  })
  assert.deepEqual(
    (await rows('original')).map(r => r.content),
    ['edited', 'partial answer']
  )
  const conflict = await post(
    { ...turn('original'), replaceFrom: (await rows('web'))[1].id },
    '',
    edits
  )
  assert.equal(conflict.status, 409)
  assert.deepEqual(
    (await rows('original')).map(r => r.content),
    ['edited', 'partial answer']
  )
  console.log('regeneration, edit and foreign target verified')
} finally {
  server.close()
  server.closeAllConnections()
  await db.end()
}
