// Every release renames changed scripts. Tabs opened before it still ask for the old names, so
// carry last week's files forward. Runs between `cf build` and `cf deploy`.
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const site = process.env.NEXT_PUBLIC_BASE_URL ?? 'https://www.everything-assistant.com'
const root = '.cloudflare/output/v1/workers/default/assets/_next/static'
const list = 'kept.json'
const week = 7 * 86_400_000
const now = Date.now()

const entries = await readdir(root, { recursive: true, withFileTypes: true })
const built = entries
  .filter(entry => entry.isFile() && entry.name !== list)
  .map(entry => join(entry.parentPath, entry.name).slice(root.length + 1))
if (!built.length) throw new Error('no built files in ' + root)

/** File name to the last time a release built it. A site that is down must not block its fix. */
const seen = await fetch(`${site}/_next/static/${list}`, { signal: AbortSignal.timeout(10_000) })
  .then(live => (live.ok ? live.json() : {}))
  .catch(() => ({}))

const kept = Object.fromEntries(built.map(file => [file, now]))
const old = Object.entries(seen).filter(
  ([file, at]) =>
    !(file in kept) && now - at < week && /^[\w./-]+$/.test(file) && !file.includes('..')
)
async function carry([file, at]) {
  const response = await fetch(`${site}/_next/static/${file}`, {
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) return console.warn('gone already:', file)
  const target = join(root, file)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, Buffer.from(await response.arrayBuffer()))
  kept[file] = at
}
while (old.length) await Promise.all(old.splice(0, 12).map(carry))

await writeFile(join(root, list), JSON.stringify(kept))
console.log(
  `${built.length} new files, ${Object.keys(kept).length - built.length} kept from earlier`
)
