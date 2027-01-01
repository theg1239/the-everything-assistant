const site = process.argv[2] ?? 'https://www.everything-assistant.com'
const root = `${site}/_next/static/`
const pages = [
  '/',
  '/login',
  '/planner',
  '/features',
  '/updates',
  '/guides',
  '/guides/grading',
  '/features/past-papers',
  '/features/past-papers/course/bcse202l',
]
const started = Date.now()
const seconds = () => Math.round((Date.now() - started) / 1000)

const get = path => fetch(new URL(path, root), { signal: AbortSignal.timeout(20_000) })
const files = await get('kept.json').then(answer => answer.json())
const released = Math.max(...Object.values(files))
const wanted = Object.keys(files).filter(file => files[file] === released)
for (const page of pages) {
  const answer = await get(page).catch(() => get(page))
  if (!answer.ok) throw new Error(`${page} answered ${answer.status}`)
  const html = await answer.text()
  for (const [, sheet] of html.matchAll(/data-rsc-css-href="([^"]+)"/g))
    if (!new RegExp(`<link[^>]*href="${sheet}"[^>]*data-precedence=`).test(html))
      throw new Error(`${page} never loads ${sheet}, its link is inside a drawing`)
  for (const [, file] of html.matchAll(/\/_next\/static\/([\w./-]+)/g))
    if (!wanted.includes(file)) wanted.push(file)
}

let missing = wanted
while (missing.length) {
  const queue = [...missing]
  missing = []
  await Promise.all(
    Array.from({ length: 12 }, async () => {
      for (let file; (file = queue.pop());) {
        const ok = await get(file).then(
          async answer => (await answer.arrayBuffer(), answer.ok),
          () => false
        )
        if (!ok) missing.push(file)
      }
    })
  )
  if (!missing.length) break
  console.log(`${missing.length} of ${wanted.length} files missing after ${seconds()}s`)
  if (seconds() > 180) throw new Error('still missing: ' + missing.join(', '))
  await new Promise(done => setTimeout(done, 5000))
}
console.log(`all ${wanted.length} files and ${pages.length} pages answered in ${seconds()}s`)
