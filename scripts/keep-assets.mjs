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

async function download(file, tries = 3) {
  try {
    const response = await fetch(`${site}/_next/static/${file}`, {
      signal: AbortSignal.timeout(15_000),
    })
    if (response.status >= 500) throw new Error(`${file} answered ${response.status}`)
    return response.ok ? Buffer.from(await response.arrayBuffer()) : null
  } catch (error) {
    if (tries === 1) throw error
    return download(file, tries - 1)
  }
}

const seen = process.env.SITE_IS_DOWN ? {} : JSON.parse((await download(list)) ?? '{}')

const kept = Object.fromEntries(built.map(file => [file, now]))
const old = Object.entries(seen).filter(
  ([file, at]) =>
    !(file in kept) && now - at < week && /^[\w./-]+$/.test(file) && !file.includes('..')
)
async function carry([file, at]) {
  const content = await download(file)
  if (!content) return console.warn('gone already:', file)
  const target = join(root, file)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, content)
  kept[file] = at
}
while (old.length) await Promise.all(old.splice(0, 12).map(carry))

await writeFile(join(root, list), JSON.stringify(kept))
console.log(
  `${built.length} new files, ${Object.keys(kept).length - built.length} kept from earlier`
)
