import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { Client } from 'pg'
import { searchArchive } from '../lib/papers/archive'

// Run with TEST_PAPERS_DATABASE_URL pointing at a disposable local PostgreSQL database.
test('archive filters are literal, newest 100 come first and the year is exact', async () => {
  const url = new URL(process.env.TEST_PAPERS_DATABASE_URL ?? '')
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  const db = new Client({ connectionString: url.href })
  const schema = 'archive_' + randomUUID().replaceAll('-', '')
  await db.connect()
  try {
    await db.query(`CREATE SCHEMA ${schema}`)
    await db.query(`CREATE TABLE ${schema}.papers AS
      SELECT n AS id, 'Test ' || n AS title, 'BCSE302L' AS course_code,
             CASE WHEN n = 1 THEN 2022 ELSE 2024 END AS year,
             CASE WHEN n = 1 THEN 'FAT' ELSE 'CAT-1' END AS exam_type,
             'A1' AS slot, 'Fall' AS semester, 'https://example.test/' || n AS file_url,
             date '2024-01-01' + n AS created_at
        FROM generate_series(1, 102) AS n`)
    url.searchParams.set('options', '-c search_path=' + schema)
    process.env.PAPERS_DATABASE_URL = url.href
    const search = (filters: { codes?: string[]; examType?: string; year?: string }) =>
      searchArchive({ codes: ['BCSE302L'], terms: [], ...filters })
    const papers = await search({ examType: 'cat1' })
    assert.deepEqual(
      papers.map(p => p.title),
      Array.from({ length: 100 }, (_, i) => 'Test ' + (102 - i))
    )
    assert.deepEqual(await search({ examType: 'fat', year: '2022' }), [
      {
        courseCode: 'BCSE302L',
        title: 'Test 1',
        url: 'https://example.test/1',
        metadata: 'A1 Fall',
        examType: 'FAT',
        year: '2022',
        source: 'Archive',
      },
    ])
    assert.deepEqual(await search({ year: '2023' }), [])
    for (const input of ['%', '_', "' OR 1=1 --"]) {
      assert.deepEqual(await search({ codes: [input] }), [])
      assert.deepEqual(await search({ examType: input }), [])
    }
  } finally {
    await db.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
    await db.end()
  }
})
