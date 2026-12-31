import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileName } from '../lib/file-name'

test('a file from the portal is shown by its own name', () => {
  for (const [name, title, module, type] of [
    [
      'Module-1_Introduction_and_performance_3e9abcde.pdf',
      'Introduction and performance',
      '1',
      'PDF',
    ],
    ['Module-2_Pipelining 1-2_0fa3bc12_1.pptx', 'Pipelining 1-2', '2', 'PPTX'],
    ['Reference sheet_0fa3bc12.docx', 'Reference sheet', undefined, 'DOCX'],
    ['M3_T4_Cache memory_2.pdf', 'Cache memory', '3', 'PDF'],
    ['Computer Architecture_BCSE205L.pdf', 'Computer Architecture BCSE205L', undefined, 'PDF'],
    ['notes', 'notes', undefined, ''],
  ] as const)
    assert.deepEqual(readFileName(name), { title, module, type })
})
