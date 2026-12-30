import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import test from 'node:test'

test('the placement sheets name no student', async () => {
  const folder = new URL('../public/placements/', import.meta.url)
  for (const name of await readdir(folder)) {
    const text = await readFile(new URL(name, folder), 'utf8')
    assert.doesNotMatch(text, /\b\d{2}[A-Z]{3}\d{4}\b/i, name)
    assert.doesNotMatch(text.split('\n')[0]!, /gender|name|email/i, name)
  }
})
