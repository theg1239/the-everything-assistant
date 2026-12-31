'use client'

import { createContext, lazy, Suspense, useContext, useMemo, type ReactNode } from 'react'
import { Streamdown, type Components } from 'streamdown/core'
import { registry } from '@/lib/answers/registry'
import { parseAnswer, type Block } from '@/lib/answers/parse'
import { knownText, parsePage, type Facts } from '@/lib/pages/page'
import type { PageMarks } from '@/lib/campus/types'
import { webUrl } from '@/lib/output-url'
import { FileLink } from '../file-link'
import { PartBoundary } from '../part-boundary'
import { Thinking } from '../ui/pending'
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
  reading: boolean
}

const Live = createContext<Pick<Props, 'facts' | 'inspect'> | null>(null)
function Fact({ name }: { name: string }) {
  const live = useContext(Live)!
  const fact = live.facts.get(name)
  if (!fact) return null
  return (
    <span
      className="study-fact"
      role="button"
      tabIndex={0}
      aria-haspopup="dialog"
      onClick={() => live.inspect(name)}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        live.inspect(name)
      }}
    >
      {String(fact.value).replace(/(\d) (am|pm)\b/gi, '$1\u00a0$2')}
    </span>
  )
}

function values(children: ReactNode): ReactNode {
  if (Array.isArray(children)) return children.map(values)
  if (typeof children !== 'string') return children
  return children
    .split(/(\{[a-z][a-z0-9_]*\})/g)
    .map((text, i) => (i % 2 === 0 ? text : <Fact key={i} name={text.slice(1, -1)} />))
}

const components: Components = {
  h1: ({ children }) => <h1>{values(children)}</h1>,
  h2: ({ children }) => <h2>{values(children)}</h2>,
  h3: ({ children }) => <h3>{values(children)}</h3>,
  h4: ({ children }) => <h4>{values(children)}</h4>,
  h5: ({ children }) => <h5>{values(children)}</h5>,
  h6: ({ children }) => <h6>{values(children)}</h6>,
  del: ({ children }) => <del>{values(children)}</del>,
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
  code: ({ children }) => <code>{values(children)}</code>,
  a: ({ children, href }) => {
    const url = webUrl(href)
    return url ? (
      <FileLink href={url} title={typeof children === 'string' ? children : undefined}>
        {children}
      </FileLink>
    ) : (
      <>{children}</>
    )
  },
  img: ({ alt }) => <>{alt}</>,
}

export function StudyDocument(props: Props) {
  const { body, facts, marks, change, ask, inspect, streaming, reading } = props
  const source = useMemo(() => parseAnswer(body), [body])
  const page = useMemo(() => parsePage(body, facts), [body, facts])
  const partial = useMemo(
    () =>
      !streaming &&
      source.blocks.some(
        block => block.kind === 'markdown' && knownText(block.text, facts) !== block.text
      ),
    [source, facts, streaming]
  )
  const inputs = new Map(page.inputs)
  for (const [name, value] of Object.entries(marks.inputs)) {
    if (source.inputs.has(name) && !facts.has(name)) inputs.set(name, value)
  }
  function render(block: Block, index: number, original: Block[]): ReactNode {
    const raw = original[index]
    if (block.kind === 'markdown') {
      const text = knownText(raw?.kind === 'markdown' ? raw.text : block.text, facts)
      if (!text.trim()) return null
      return (
        <Streamdown
          key={index}
          className="study-prose"
          mode="static"
          skipHtml
          controls={false}
          lineNumbers={false}
          codeBlockMaxHeight={0}
          components={components}
          rehypePlugins={[]}
        >
          {text}
        </Streamdown>
      )
    }
    if (block.kind === 'literal') return <span key={index}>{block.text}</span>
    if (block.kind === 'sketch') {
      const fallback = (
        <p className="study-stage" style={{ minHeight: block.height + 48 }}>
          {block.alt}
        </p>
      )
      return streaming ? (
        <div key={block.key}>{fallback}</div>
      ) : (
        <Suspense key={block.key} fallback={fallback}>
          <Sketch key={block.html} block={block} facts={facts} />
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
          reading,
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
  const groups: { start: number; blocks: Block[]; card: boolean }[] = []
  page.blocks.forEach((block, start) => {
    const card = block.kind === 'part' && block.tag !== 'Ask'
    const last = groups.at(-1)
    if (last && last.card === card) last.blocks.push(block)
    else groups.push({ start, blocks: [block], card })
  })
  return (
    <Live value={{ facts, inspect }}>
      <article className="study-document" aria-busy={streaming}>
        {partial && (
          <button type="button" className="study-partial" onClick={() => inspect('')}>
            {reading ? (
              <Thinking>reading your records from VTOP</Thinking>
            ) : (
              'part of this page needs a record that has not been read'
            )}
          </button>
        )}
        {groups.map(({ start, blocks, card }) => {
          const content = blocks.map((block, i) => render(block, start + i, source.blocks))
          return card ? (
            <div key={'card' + start} className="study-stage study-parts">
              {content}
            </div>
          ) : (
            content
          )
        })}
      </article>
    </Live>
  )
}
