'use client'

import { lazy, Suspense, useMemo, type ReactNode } from 'react'
import { Streamdown, type Components } from 'streamdown/core'
import { registry } from '@/lib/answers/registry'
import { parseAnswer, type Block } from '@/lib/answers/parse'
import { parsePage, type Facts } from '@/lib/pages/page'
import type { PageMarks } from '@/lib/campus/types'
import { webUrl } from '@/lib/output-url'
import { PartBoundary } from '../interactive-answer'
import './document.css'

const Sketch = lazy(() => import('./sketch'))
type Props = {
  body: string
  facts: Facts
  marks: PageMarks
  change: (marks: PageMarks) => void
  ask: (wish: string) => void
  inspect: (name: string) => void
  streaming: boolean
}

function prose(facts: Facts, inspect: Props['inspect']): Components {
  function values(children: ReactNode): ReactNode {
    if (Array.isArray(children)) return children.map(values)
    if (typeof children !== 'string') return children
    return children.split(/(\{[a-z][a-z0-9_]*\})/g).map((text, i) => {
      if (i % 2 === 0) return text
      const name = text.slice(1, -1)
      const fact = facts.get(name)
      return fact ? (
        <button
          key={i}
          className="study-fact"
          type="button"
          aria-haspopup="dialog"
          onClick={() => inspect(name)}
        >
          {fact.value}
        </button>
      ) : (
        <span key={i} className="text-muted-foreground">
          unavailable
        </span>
      )
    })
  }
  return {
    h1: ({ children }) => <h1>{values(children)}</h1>,
    h2: ({ children }) => <h2>{values(children)}</h2>,
    h3: ({ children }) => <h3>{values(children)}</h3>,
    h4: ({ children }) => <h4>{values(children)}</h4>,
    p: ({ children }) => <p>{values(children)}</p>,
    strong: ({ children }) => <strong>{values(children)}</strong>,
    em: ({ children }) => <em>{values(children)}</em>,
    li: ({ children }) => <li>{values(children)}</li>,
    table: ({ children }) => (
      <div role="region" aria-label="table" tabIndex={0} className="overflow-x-auto">
        <table>{children}</table>
      </div>
    ),
    th: ({ children }) => <th>{values(children)}</th>,
    td: ({ children }) => <td>{values(children)}</td>,
    pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
    code: ({ children }) => <code>{children}</code>,
    a: ({ children, href }) => {
      const url = webUrl(href)
      return url ? (
        <a href={url} target="_blank" rel="noopener noreferrer">
          {children}
        </a>
      ) : (
        <>{children}</>
      )
    },
    img: ({ alt }) => <>{alt}</>,
  }
}

export function StudyDocument({ body, facts, marks, change, ask, inspect, streaming }: Props) {
  const source = useMemo(() => parseAnswer(body), [body])
  const page = useMemo(() => parsePage(body, facts), [body, facts])
  const components = useMemo(() => prose(facts, inspect), [facts, inspect])
  const inputs = new Map(page.inputs)
  for (const [name, value] of Object.entries(marks.inputs)) {
    if (source.inputs.has(name) && !facts.has(name)) inputs.set(name, value)
  }
  function render(block: Block, index: number, original: Block[]): ReactNode {
    const raw = original[index]
    if (block.kind === 'markdown') {
      return (
        <Streamdown
          key={index}
          className="study-prose"
          mode="static"
          skipHtml
          controls={false}
          components={components}
          rehypePlugins={[]}
        >
          {raw?.kind === 'markdown' ? raw.text : block.text}
        </Streamdown>
      )
    }
    if (block.kind === 'literal') return <span key={index}>{block.text}</span>
    if (block.kind === 'sketch') {
      const fallback = <p style={{ minHeight: block.height }}>{block.alt}</p>
      return streaming ? (
        <div key={block.key}>{fallback}</div>
      ) : (
        <Suspense key={block.key} fallback={fallback}>
          <Sketch block={block} facts={facts} />
        </Suspense>
      )
    }
    const before = raw?.kind === 'part' && raw.key === block.key ? raw : undefined
    const items =
      before && 'items' in before.data
        ? before.data.items.filter((item): item is string => typeof item === 'string')
        : []
    const quiz = before?.tag === 'Quiz' ? registry.Quiz.schema.safeParse(before.data) : undefined
    return (
      <PartBoundary key={block.key} fallback={block.plain(inputs)}>
        {block.render({
          id: block.key,
          inputs,
          ask,
          change: (name, value) => change({ ...marks, inputs: { ...marks.inputs, [name]: value } }),
          picked: 'name' in block.data ? Object.hasOwn(marks.inputs, block.data.name) : undefined,
          quiz: quiz?.success
            ? {
                items: quiz.data.items,
                answers: marks.answers,
                save: answers => change({ ...marks, answers }),
              }
            : undefined,
          checklist: {
            items,
            ticks: marks.ticks,
            tick: (item, checked) =>
              change({ ...marks, ticks: { ...marks.ticks, [item]: checked } }),
          },
          children: block.children.map((child, i) => render(child, i, before?.children ?? [])),
        })}
      </PartBoundary>
    )
  }
  return (
    <article className="study-document" aria-busy={streaming}>
      {page.blocks.map((block, i) => render(block, i, source.blocks))}
    </article>
  )
}
