import type { Fact } from '../campus/types'
import { evaluate } from '../answers/formula'
import { parseAnswer, type Block } from '../answers/parse'

export type Facts = ReadonlyMap<string, Fact>

const FACT = /\{([a-z][a-z0-9_]*)\}/g
const SKETCH_LIMIT = 24_000

/** Runs `change` on every line the student reads and leaves sketch code alone. */
function eachLine(body: string, change: (line: string, isPart: boolean) => string) {
  let fence = ''
  return body
    .split(/\r?\n/)
    .map(line => {
      const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
      if (fence) {
        if (marker?.[1]?.startsWith(fence) && !marker[2]?.trim()) fence = ''
        return line
      }
      if (marker?.[2]?.trim().startsWith('sketch')) {
        fence = marker[1]!
        return line
      }
      return change(line, /^ {0,3}<[A-Z]/.test(line))
    })
    .join('\n')
}

/** Puts today's values into a page or email. Values are data, so they never act as markup. */
export function fillFacts(body: string, facts: Facts) {
  return eachLine(body, (line, isPart) =>
    line.replace(FACT, (match, name: string) => {
      const fact = facts.get(name)
      if (!fact) return match
      const value = String(fact.value).replace(/\s+/g, ' ')
      return isPart
        ? JSON.stringify(value).slice(1, -1).replace(/[<>]/g, '')
        : value.replace(/[\\`*_[\]<>|#~]/g, '\\$&')
    })
  )
}

export function parsePage(body: string, facts: Facts) {
  const { blocks, inputs } = parseAnswer(fillFacts(body, facts))
  const values = new Map(inputs)
  for (const { name, value } of facts.values())
    if (typeof value === 'number') values.set(name, value)
  return { blocks, inputs: values }
}

/**
 * What a writer must fix before a page or email can be shown, in words it can act on. It checks
 * that facts are real and the page runs. What the page says and how is the writer's business.
 */
export function checkPage(body: string, facts: Facts, links: ReadonlySet<string> = new Set()) {
  const problems = new Set<string>()
  const typed = [...facts.values()].filter(({ value }) =>
    typeof value === 'number' ? !Number.isInteger(value) : /\d/.test(value) && value.length > 3
  )
  eachLine(body, line => {
    for (const [, name] of line.matchAll(FACT))
      if (!facts.has(name!)) problems.add(`there is no fact called {${name}}`)
    for (const { name, value } of typed) {
      const text = String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (new RegExp(`(?<![\\w.])${text}(?![\\w]|\\.\\d)`, 'i').test(line))
        problems.add(`"${value}" is typed by hand, use {${name}} so it stays current`)
    }
    for (const [, url] of line.matchAll(/\]\(([^)\s]+)[^)]*\)/g))
      if (!links.has(url!)) problems.add(`${url} is not a link you were given`)
    if (/\u2014/.test(line)) problems.add('no em dashes')
    if (/<(?:script|style|iframe|img|div|span|a)\b/i.test(line))
      problems.add('HTML only runs inside a sketch')
    return line
  })

  const { blocks, inputs } = parsePage(body, facts)
  function visit(block: Block) {
    if (block.kind === 'literal') problems.add(`a part near "${block.text}" is not written correctly`)
    if (block.kind === 'sketch') {
      if (!block.alt) problems.add('a sketch needs alt="what it shows"')
      if (block.html.length > SKETCH_LIMIT) problems.add('a sketch is too long, simplify it')
    }
    if (block.kind !== 'part') return
    const { data } = block
    if ('name' in data && facts.has(data.name))
      problems.add(`"${data.name}" is already a fact, rename the control`)
    const formulas =
      'rows' in data
        ? data.rows.map(([, value]) => value)
        : 'formula' in data
          ? [data.formula]
          : []
    for (const formula of formulas)
      if (typeof formula === 'string' && evaluate(formula, inputs) === undefined)
        problems.add(`the formula ${formula} does not work out`)
    block.children.forEach(visit)
  }
  blocks.forEach(visit)
  return [...problems]
}
