import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const vinext = new URL('../node_modules/vinext/dist/', import.meta.url)

test('saved pages can still be dropped through the installed vinext', async () => {
  const entry = await readFile(new URL('server/app-browser-entry.js', vinext), 'utf8')
  assert.match(entry, /\bclearNavigationCaches:/, 'the browser entry no longer offers it')

  Object.assign(globalThis, { window: globalThis })
  const { canSavePages, forgetSavedPages } = await import('../lib/saved-pages')
  assert.equal(canSavePages(), false)

  const { registerNavigationRuntimeFunctions } = await import(
    new URL('client/navigation-runtime.js', vinext).href
  )
  const dropped: unknown[] = []
  registerNavigationRuntimeFunctions({
    clearNavigationCaches: (options: unknown) => dropped.push(options),
  })
  assert.equal(canSavePages(), true)
  forgetSavedPages()
  assert.deepEqual(dropped, [{ pingVisibleLinks: false }])
})
