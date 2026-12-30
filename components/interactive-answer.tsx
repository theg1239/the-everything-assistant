'use client'

import { Component, useState, type ReactNode } from 'react'
import { parseAnswer, type Block } from '@/lib/answers/parse'
import type { ToolCall } from '@/lib/chat-message'

export type Segment = {
  type: 'reasoning' | 'text' | 'tools' | 'sources'
  content?: string
  toolCalls?: ToolCall[]
  reasoningText?: string
  sources?: { url: string; title?: string }[]
}

type Props = {
  id: string
  segments: Segment[]
  render: (segment: Segment, index: number) => ReactNode
  ask?: (text: string) => void
}

export class PartBoundary extends Component<{ children: ReactNode; fallback: string }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export default function InteractiveAnswer({ id, segments, render, ask }: Props) {
  const [changes, setChanges] = useState(new Map<string, number>())
  const inputs = new Map<string, number>()
  const tools = segments.flatMap(segment => segment.toolCalls ?? [])
  const placed = new Map<Block, ToolCall>()
  const order = new Map<Block, number>()
  const claimed = new Set<string>()

  function place(block: Block) {
    if (block.kind !== 'part') return
    order.set(block, order.size)
    const { data } = block
    if ('tool' in data) {
      const tool = tools.find(
        t => t.toolName === data.tool && t.state === 'result' && !claimed.has(t.toolCallId)
      )
      if (tool) {
        placed.set(block, tool)
        claimed.add(tool.toolCallId)
      }
    }
    block.children.forEach(place)
  }

  const parsed = segments.map(segment => {
    if (segment.type !== 'text' || !segment.content) return
    const answer = parseAnswer(segment.content)
    answer.inputs.forEach((value, name) => inputs.set(name, changes.get(name) ?? value))
    answer.blocks.forEach(place)
    return answer.blocks
  })

  return segments.map((segment, index) => {
    const blocks = parsed[index]
    if (!blocks) {
      if (!segment.toolCalls) return render(segment, index)
      const toolCalls = segment.toolCalls.filter(t => !claimed.has(t.toolCallId))
      return toolCalls.length ? render({ ...segment, toolCalls }, index) : null
    }
    function show(block: Block, i: number): ReactNode {
      if (block.kind === 'markdown')
        return <div key={i}>{render({ type: 'text', content: block.text }, index)}</div>
      if (block.kind !== 'part') return <span key={i}>{block.text}</span>
      const tool = placed.get(block)
      if (block.tag === 'Result' && !tool) return null
      const key = `${id}-${order.get(block)}-${block.tag}`
      return (
        <PartBoundary key={key} fallback={block.plain(inputs)}>
          {block.render({
            id: key,
            inputs,
            ask,
            change: (name, value) => setChanges(prev => new Map(prev).set(name, value)),
            children: tool
              ? render({ type: 'tools', toolCalls: [tool] }, index)
              : block.children.map(show),
          })}
        </PartBoundary>
      )
    }
    return (
      <div key={index} className="interactive-answer flex min-w-0 flex-col gap-3 break-words">
        {blocks.map(show)}
      </div>
    )
  })
}
