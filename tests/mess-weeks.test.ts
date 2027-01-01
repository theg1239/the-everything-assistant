import assert from 'node:assert/strict'
import test from 'node:test'
import { messWeeks } from '../lib/scrapers/mess-menu-scraper'

const december = { menu: [{ date: '2026-12-31', menu: [{ type: 2, menu: 'Rice, Dal' }] }] }

test('a menu that is not out yet is not the same as one that did not load', async t => {
  t.mock.method(console, 'error', () => {})
  t.mock.method(globalThis, 'fetch', async (url: string) =>
    url.includes('hostel-2') ? new Response('', { status: 503 }) : Response.json(december)
  )
  const last = await messWeeks('2026-12-31')
  assert.deepEqual(last['mens-veg'], { '2026-12-31': { lunch: ['Rice', 'Dal'] } })
  const next = await messWeeks('2027-01-02')
  assert.deepEqual(next['mens-veg'], {})
  assert.equal(next['ladies-veg'], undefined)
})
