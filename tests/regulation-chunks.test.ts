import assert from 'node:assert/strict'
import test from 'node:test'
import { regulationChunks } from '../scripts/regulation-chunks'

test('each chunk names its section, and lists and page furniture are not sections', async () => {
  const pages = [
    '2\nCONTENTS PAGE NOS.\n2.0 Scope 3\n8.0 Attendance 19\n9.9 Perusal of Answer Sheets and\nDeclaration of Results 26',
    '3\n2. Scope\nAll students.\n1. Attendance\nBe present.\n1. Shortage of attendance\n2. Scope creepProceedings of the 80th Academic Council (20.11.2025)122',
    '4\n9.9 Perusal of Answer Sheets and Declaration of Results\nAnswer scripts are returned.',
  ]
  const { chunks, sections } = await regulationChunks(pages, 'rules')
  assert.deepEqual(sections, [
    '2 Scope',
    '8 Attendance',
    '9.9 Perusal of Answer Sheets and Declaration of Results',
  ])
  assert.match(chunks[1]!, /^rules, section 8 Attendance\nBe present\.\n1\. Shortage of attendance/)
  assert.doesNotMatch(chunks.join(), /Proceedings/)
})
