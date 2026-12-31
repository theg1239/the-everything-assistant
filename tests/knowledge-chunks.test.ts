import assert from 'node:assert/strict'
import test from 'node:test'
import { knowledgeChunks } from '../scripts/knowledge-chunks'

test('every passage carries the headings it came from', async () => {
  const long = Array.from({ length: 40 }, (_, i) => `- fact number ${i} about rooms`).join('\n')
  const chunks = await knowledgeChunks(
    `# All\n\n## CAMPUS\n### hostels\n${long}\n\n### dining\n- opens at 7 am\n\n## PLACEMENTS\n- numbers\n`
  )
  const hostels = chunks.filter(chunk => chunk.startsWith('CAMPUS: hostels\n'))
  assert.ok(hostels.length > 1)
  assert.equal(hostels.join('\n').match(/fact number/g)?.length, 40)
  assert.deepEqual(chunks.slice(hostels.length), [
    'CAMPUS: dining\n- opens at 7 am',
    'PLACEMENTS\n- numbers',
  ])
})
