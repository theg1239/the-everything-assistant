import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { parseAst, type ESTree } from 'vite'

type Row = { slot: string; venue?: string; faculty: string }
type Lists = Record<string, Record<string, Record<string, Row[]>>>

const root = process.argv[2]
if (!root || !process.argv[3])
  throw new Error('usage: tsx scripts/ffcs-data.mts <course lists folder> <semester>')
const loaded = new Map<string, Record<string, unknown>>()

function nameOf(node: ESTree.Node) {
  if (node.type === 'Identifier') return node.name
  if (node.type === 'Literal') return String(node.value)
  throw new Error('cannot name ' + node.type)
}

function load(path: string): Record<string, unknown> {
  const file = [path + '.ts', join(path, 'index.ts')].find(existsSync)
  if (!file) throw new Error('missing ' + path)
  const known = loaded.get(file)
  if (known) return known
  const exported: Record<string, unknown> = {}
  loaded.set(file, exported)
  const scope: Record<string, unknown> = {}

  function read(node: ESTree.Node): unknown {
    if (node.type === 'Literal') return node.value
    if (node.type === 'TemplateLiteral' && !node.expressions.length)
      return node.quasis[0]!.value.cooked
    if (
      node.type === 'TSAsExpression' ||
      node.type === 'TSSatisfiesExpression' ||
      node.type === 'ParenthesizedExpression'
    )
      return read(node.expression)
    if (node.type === 'Identifier' && node.name in scope) return scope[node.name]
    if (node.type === 'ArrayExpression') return node.elements.map(part => part && read(part))
    if (node.type === 'ObjectExpression') {
      const value: Record<string, unknown> = {}
      for (const part of node.properties) {
        if (part.type === 'SpreadElement') Object.assign(value, read(part.argument))
        else value[nameOf(part.key)] = read(part.value)
      }
      return value
    }
    throw new Error(`${file}: cannot read ${node.type}`)
  }

  for (const statement of parseAst(readFileSync(file, 'utf8'), { lang: 'ts' }).body) {
    if (statement.type === 'ImportDeclaration') {
      const from = load(join(dirname(file), statement.source.value))
      for (const part of statement.specifiers) {
        const name = part.type === 'ImportSpecifier' ? nameOf(part.imported) : ''
        const only = Object.values(from)
        if (!(name in from) && only.length !== 1) throw new Error(`${file}: no ${name}`)
        scope[part.local.name] = from[name] ?? only[0]
      }
    }
    const declared = statement.type === 'ExportNamedDeclaration' ? statement.declaration : statement
    if (declared?.type !== 'VariableDeclaration') continue
    for (const { id, init } of declared.declarations) {
      const name = nameOf(id)
      scope[name] = init && read(init)
      if (statement !== declared) exported[name] = scope[name]
    }
  }
  return exported
}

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
