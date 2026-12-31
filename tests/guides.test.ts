import assert from 'node:assert/strict'
import test from 'node:test'
import sitemap from '../app/sitemap'
import { GUIDES } from '../lib/guides'

const strings = (value: unknown): string[] =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(strings)
      : []

test('every link in a guide leads to a page we have', () => {
  const pages = new Set(sitemap().map(({ url }) => new URL(url).pathname))
  for (const guide of GUIDES) {
    assert.ok(pages.has('/guides/' + guide.slug), guide.slug)
    const paths = strings(guide).filter(text => /^\/[a-z]/.test(text))
    assert.ok(paths.length > 0)
    for (const path of [...paths, ...guide.related.map(slug => '/guides/' + slug)])
      assert.ok(pages.has(path), `${guide.slug} links to ${path}`)
  }
})
