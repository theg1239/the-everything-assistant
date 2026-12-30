/**
 * Refreshes public/ffcs from CodeChef VIT's course lists (MIT, github.com/CodeChefVIT/ffcs).
 *
 *   git clone --depth 1 https://github.com/CodeChefVIT/ffcs /tmp/ffcs
 *   pnpm tsx scripts/ffcs-data.mts /tmp/ffcs 'winter 2026-27'
 *
 * Their files are parsed as text. Nothing from the clone runs.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseAst } from 'vite'

type Row = { slot: string; venue?: string; faculty: string }
type Lists = Record<string, Record<string, Record<string, Row[]>>>
// The parser's nodes, read by shape. Anything unexpected stops the script.
type Node = { type: string; [key: string]: any }

const root = process.argv[2]
if (!root || !process.argv[3]) throw new Error('pass the cloned folder and the semester')
const loaded = new Map<string, Record<string, unknown>>()

function load(path: string): Record<string, unknown> {
  const file = [path + '.ts', join(path, 'index.ts')].find(existsSync)
  if (!file) throw new Error('missing ' + path)
  const known = loaded.get(file)
  if (known) return known
  const exported: Record<string, unknown> = {}
  loaded.set(file, exported)
  const scope: Record<string, unknown> = {}

  function read(node: Node): unknown {
    if (node.type === 'Literal') return node.value
    if (node.type === 'TemplateLiteral' && !node.expressions.length)
      return node.quasis[0].value.cooked
    if (/^TS(As|Satisfies)Expression$|^ParenthesizedExpression$/.test(node.type))
      return read(node.expression)
    if (node.type === 'Identifier' && node.name in scope) return scope[node.name]
    if (node.type === 'ArrayExpression') return node.elements.map(read)
    if (node.type === 'ObjectExpression') {
      const value: Record<string, unknown> = {}
      for (const part of node.properties) {
        if (part.type === 'SpreadElement') Object.assign(value, read(part.argument))
        else value[part.key.name ?? part.key.value] = read(part.value)
      }
      return value
    }
    throw new Error(`${file}: cannot read ${node.type}`)
  }

  const program = parseAst(readFileSync(file, 'utf8'), { lang: 'ts' }) as unknown as Node
  for (const statement of program.body) {
    if (statement.type === 'ImportDeclaration') {
      const from = load(join(dirname(file), statement.source.value))
      for (const { local, imported } of statement.specifiers) {
        // Some of their files export a single list under another name than the one imported.
        const only = Object.values(from)
        if (!(imported.name in from) && only.length !== 1)
          throw new Error(`${file}: no ${imported.name}`)
        scope[local.name] = from[imported.name] ?? only[0]
      }
    }
    const declared = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement
    if (declared?.type !== 'VariableDeclaration') continue
    for (const { id, init } of declared.declarations) {
      scope[id.name] = read(init)
      if (statement !== declared) exported[id.name] = scope[id.name]
    }
  }
  return exported
}

/** Their name for each list, with the school and intake it covers. Sorted as students look for them. */
const covers: [name: string, id: string, school: string, intake: string][] = [
  'SCOPE',
  'SCORE',
  'SENSE',
  'SELECT',
  'SMEC',
  'SCE',
  'SHINE',
  'SBST',
  'SCHEME',
].flatMap((school): [string, string, string, string][] => [
  [`${school} ('25 Batch)`, `${school.toLowerCase()}-25`, school.toLowerCase(), '2025 or later'],
  [school, school.toLowerCase(), school.toLowerCase(), '2024 or earlier'],
])
covers.push(
  ['MTech', 'mtech-scope', 'scope', 'integrated m.tech'],
  ["MIS ('25 Batch)", 'mtech-score', 'score', 'integrated m.tech']
)

const lists = load(join(root, 'src/data/faculty')).data as Lists
const unknown = Object.keys(lists).filter(
  name =>
    !covers.some(([known]) => known === name) &&
    Object.values(lists[name]!).some(g => Object.keys(g).length)
)
if (unknown.length) throw new Error('new lists: ' + unknown.join(', '))

const out = new URL('../public/ffcs/', import.meta.url)
for (const file of readdirSync(out)) if (/^[a-z0-9-]+\.json$/.test(file)) rmSync(new URL(file, out))
const index = covers.flatMap(([name, id, school, intake]) => {
  const groups = Object.fromEntries(
    Object.entries(lists[name] ?? {}).filter(([, courses]) => Object.keys(courses).length)
  )
  const courses = Object.values(groups).flatMap(group => Object.values(group))
  if (!courses.length) return []
  writeFileSync(new URL(id + '.json', out), JSON.stringify(groups) + '\n')
  console.log(id, courses.length, 'courses', courses.flat().length, 'sections')
  return [{ id, school, intake }]
})
const read = execFileSync('git', ['-C', root, 'log', '-1', '--format=%cs'], { encoding: 'utf8' })
writeFileSync(
  new URL('lists.json', out),
  JSON.stringify({ semester: process.argv[3], read: read.trim(), lists: index }, null, 2) + '\n'
)
