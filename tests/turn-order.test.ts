import assert from 'node:assert/strict'
import test from 'node:test'
import { cardsOf } from '../components/artifacts/cards'
import { activity } from '../lib/activity'
import type { ToolCall } from '../lib/chat-message'

const syllabus = (code: string): ToolCall => ({
  toolCallId: code,
  toolName: 'getSyllabus',
  args: { query: code },
  state: 'result',
  result: { success: true, code, title: code, filename: `${code}.pdf` },
})

test('syllabi found one by one share a card, each course once', () => {
  const cards = cardsOf(['BMAT201L', 'BMEE401L', 'BMAT201L'].map(syllabus), true)
  assert.equal(cards.length, 1)
  const [{ result }] = cards as [(typeof cards)[number]]
  assert.deepEqual(result.type === 'syllabus' && result.data.map(item => item.detail), [
    'BMAT201L',
    'BMEE401L',
  ])
})

test('a card appears only when its lookup has finished', () => {
  const call: ToolCall = { ...syllabus('BMAT201L'), state: 'call', result: undefined }
  assert.deepEqual(cardsOf([call], false), [])
  assert.equal(activity([syllabus('BMEE401L'), call]), 'finding the syllabus')
  assert.equal(activity([syllabus('BMEE401L')]), undefined)
})

test('a running VTOP lookup names the record, not the login', () => {
  const read = (command: string): ToolCall => ({
    toolCallId: command,
    toolName: 'queryVTOP',
    args: { command },
    state: 'call',
    result: undefined,
  })
  assert.equal(activity([read('da'), read('msg')]), 'checking assignments')
})

test('a failed lookup stays quiet when the reply explains it', () => {
  const failed: ToolCall = {
    toolCallId: 'a',
    toolName: 'getMessMenu',
    state: 'error',
    result: undefined,
  }
  assert.equal(cardsOf([failed], true).length, 0)
  assert.equal(cardsOf([failed], false)[0]?.result.type, 'error')
})

test('two VTOP lookups without a login ask to link once', () => {
  const locked = (command: string): ToolCall => ({
    toolCallId: command,
    toolName: 'queryVTOP',
    args: { command },
    state: 'result',
    result: {
      success: false,
      command,
      requiresCredentials: true,
      errorKind: 'missing_credentials',
    },
  })
  assert.deepEqual(
    cardsOf([locked('marks'), locked('attendance')], true).map(card => card.result.type),
    ['login']
  )
})
