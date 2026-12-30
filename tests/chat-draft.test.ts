import assert from 'node:assert/strict'
import test from 'node:test'
import { createChatInputStore, syncChatDraft } from '../lib/stores/chat-input-store'

test('drafts survive a chat switch and stay recoverable while sending', () => {
  const values = new Map<string, string>()
  const storage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  }
  let sending = false
  function open(id: string, initial = '') {
    const store = createChatInputStore(initial)
    const close = syncChatDraft(store, id, () => sending, storage)
    return { store, close }
  }
  const first = open('math')
  first.store.getState().setInput('check my proof\nlet n be odd')
  first.close()
  const other = open('sql')
  assert.equal(other.store.getState().input, '')
  other.store.getState().setInput('what is a join?')
  other.close()
  const back = open('math')
  assert.equal(back.store.getState().input, 'check my proof\nlet n be odd')
  sending = true
  back.store.getState().setInput('')
  back.close()
  sending = false
  const retry = open('math')
  assert.equal(retry.store.getState().input, 'check my proof\nlet n be odd')
  retry.store.getState().setInput('')
  retry.close()
  assert.equal(open('math').store.getState().input, '')
  assert.equal(
    open('sql', 'typed before hydration').store.getState().input,
    'typed before hydration'
  )
  values.set('math', 'what is a set?')
  const answered = createChatInputStore()
  syncChatDraft(answered, 'math', () => false, storage, 'what is a set?')
  assert.equal(answered.getState().input, '', 'a question already in the chat is not a draft')
  assert.equal(values.has('math'), false)
})
