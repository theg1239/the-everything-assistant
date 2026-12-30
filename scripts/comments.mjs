import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { extname, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseSync } from 'vite'

const baseline = 'scripts/comments.json'
const scripts = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'])
const directive =
  /^[\s*]*(?:@ts-|eslint-|oxlint-|prettier-|stylelint-|@vite-|@__PURE__|#__PURE__|webpack|istanbul|c8 |#region|\/ *<reference|@type\b|@jsx|!)/

export const codeFiles = () =>
  execFileSync('git', ['ls-files', '-co', '--exclude-standard', '--deduplicate'], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter(file => scripts.has(extname(file)) || /\.(css|prisma)$/.test(file))
    .filter(file => !/^(public|prisma\/generated)\/|\.min\.|\.d\.ts$/.test(file))

function match(source, pattern) {
  return [...source.matchAll(pattern)]
    .filter(found => found.groups?.comment)
    .map(found => {
      const start = found.index + found[0].indexOf(found.groups.comment)
      const end = start + found.groups.comment.length
      return { start, end, value: source.slice(start + 2, end).replace(/\*\/$/, '') }
    })
}

function emptyContainers(node, found = []) {
  if (Array.isArray(node)) for (const child of node) emptyContainers(child, found)
  else if (node && typeof node === 'object') {
    if (node.type === 'JSXExpressionContainer' && node.expression.type === 'JSXEmptyExpression')
      found.push(node)
    else for (const child of Object.values(node)) emptyContainers(child, found)
  }
  return found
}

function read(file, source) {
  if (file.endsWith('.css'))
    return match(source, /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|(?<comment>\/\*[\s\S]*?\*\/)/g)
  if (file.endsWith('.prisma')) return match(source, /"(?:\\.|[^"\\])*"|(?<comment>\/\/[^\n\r]*)/g)
  const { comments, program, errors } = parseSync(file, source)
  if (errors.length) throw new Error(`${file} does not parse: ${errors[0].message}`)
  const containers = emptyContainers(program)
  return comments.map(comment => {
    const holder = containers.find(box => box.start < comment.start && comment.end < box.end)
    const shared = holder && comments.filter(c => holder.start < c.start && c.end < holder.end)
    return holder && shared.length === 1
      ? { ...comment, start: holder.start, end: holder.end }
      : comment
  })
}

export const commentsIn = (file, source = readFileSync(file, 'utf8')) =>
  read(file, source)
    .filter(({ value, start }) => !directive.test(value) && !source.startsWith('#!', start))
    .map(({ value, start, end }) => ({
      file,
      start,
      end,
      line: source.slice(0, start).split('\n').length,
      text: value
        .replace(/\n\s*\*+ ?/g, ' ')
        .replace(/^[*/]+/, '')
        .replace(/\s+/g, ' ')
        .trim(),
    }))

export function without(source, comments) {
  let out = source
  for (const { start, end } of comments.toSorted((a, b) => b.start - a.start)) {
    const before = out.slice(0, start)
    const after = out.slice(end)
    const alone = /(^|\n)[ \t]*$/.test(before) && /^[ \t]*(\r?\n|$)/.test(after)
    if (!alone) {
      const last = /^[ \t]*(\r?\n|$)/.test(after)
      out = (last ? before.replace(/[ \t]+$/, '') : before) + after.replace(/^[ \t]+/, '')
      continue
    }
    const head = before.replace(/[ \t]*$/, '')
    const rest = after.replace(/^[ \t]*(\r?\n)?/, '')
    const opens = !head || /(^|\n)[ \t]*\r?\n$|[{([]\r?\n$/.test(head)
    out = head + (opens ? rest.replace(/^([ \t]*\r?\n)+/, '') : rest)
  }
  return comments.length ? out.replace(/(\r?\n)\s*$/, '$1') : out
}

const count = () =>
  Object.fromEntries(
    codeFiles()
      .map(file => [file, commentsIn(file).length])
      .filter(([, n]) => n)
  )

function chosen(targets) {
  const files = codeFiles()
  return targets.flatMap(target => {
    const [, path, line] = /^(.*?)(?::(\d+))?$/.exec(relative(process.cwd(), resolve(target)))
    const inside = files.filter(file => !path || file === path || file.startsWith(path + '/'))
    if (!inside.length) throw new Error(`No code at ${target}`)
    return inside.flatMap(file => commentsIn(file).filter(c => !line || c.line === Number(line)))
  })
}

const commands = {
  list(targets) {
    for (const { file, line, text } of chosen(targets.length ? targets : ['.']))
      console.log(`${file}:${line} ${text}`)
  },
  delete(targets) {
    if (!targets.length) throw new Error('Name the files, folders or file:line to delete from.')
    const found = Map.groupBy(chosen(targets), comment => comment.file)
    for (const [file, comments] of found) {
      const source = readFileSync(file, 'utf8')
      writeFileSync(file, without(source, comments))
      console.log(`${file} ${comments.length}`)
    }
  },
  check() {
    const allowed = JSON.parse(readFileSync(baseline, 'utf8'))
    const now = count()
    const over = Object.keys(now).filter(file => now[file] > (allowed[file] ?? 0))
    for (const file of over) {
      console.error(`${file} has ${now[file]} comments, ${allowed[file] ?? 0} allowed`)
      for (const { line, text } of commentsIn(file)) console.error(`  ${file}:${line} ${text}`)
    }
    if (over.length) {
      console.error(
        '\nDelete them, or move the decision to docs/adr. See .claude/skills/delete-comment.'
      )
      process.exitCode = 1
      return
    }
    const fewer = Object.keys(allowed).filter(file => allowed[file] > (now[file] ?? 0))
    if (fewer.length) {
      console.error(`Fewer comments than allowed in ${fewer.join(', ')}.`)
      console.error('Run node scripts/comments.mjs lower and commit scripts/comments.json.')
      process.exitCode = 1
    }
  },
  lower() {
    const allowed = JSON.parse(readFileSync(baseline, 'utf8'))
    const now = count()
    const next = Object.entries(allowed)
      .map(([file, n]) => [file, Math.min(n, now[file] ?? 0)])
      .filter(([, n]) => n)
    writeFileSync(baseline, JSON.stringify(Object.fromEntries(next), null, 2) + '\n')
  },
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [name = 'check', ...targets] = process.argv.slice(2)
  if (!Object.hasOwn(commands, name)) throw new Error(`Unknown command ${name}`)
  commands[name](targets)
}
