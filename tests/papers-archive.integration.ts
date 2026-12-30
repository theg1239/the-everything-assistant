import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { Client } from 'pg'
import { searchArchive } from '../lib/papers/archive'

// Run with TEST_PAPERS_DATABASE_URL pointing at a disposable local PostgreSQL database.
test('archive aliases, literal filters, newest 50 and exact year', async () => {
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
        FROM generate_series(1, 52) AS n`)
    url.searchParams.set('options', '-c search_path=' + schema)
    process.env.PAPERS_DATABASE_URL = url.href
    const papers = await searchArchive({ subject: 'cse302', exam: 'cat1' })
    assert.deepEqual(
      papers.map(p => p.title),
      Array.from({ length: 50 }, (_, i) => 'Test ' + (52 - i))
    )
    const one = await searchArchive({
      courseCode: 'bcse302l',
      subject: 'ignored',
      examType: 'fa',
      exam: 'ignored',
      year: '2022',
    })
    assert.deepEqual(one, [
      {
        title: 'Test 1',
        url: 'https://example.test/1',
        metadata: 'A1 Fall',
        examType: 'FAT',
        year: '2022',
        source: 'VIT Papers Archive',
      },
    ])
    assert.deepEqual(await searchArchive({ courseCode: 'BCSE302L', year: '2023' }), [])
    for (const input of ['%', '_', "' OR 1=1 --"]) {
      assert.deepEqual(await searchArchive({ subject: input }), [])
      assert.deepEqual(await searchArchive({ subject: 'BCSE302L', exam: input }), [])
    }
  } finally {
    await db.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
    await db.end()
  }
})
