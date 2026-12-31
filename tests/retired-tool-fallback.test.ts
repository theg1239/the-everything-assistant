import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { fromStored, messageTools } from '../lib/chat-message'
import { getArtifactConfig } from '../components/artifacts/results'
import { ToolCallDisplay } from '../components/tool-call-display'
import { GeneralCard } from '../components/artifacts/general-card'
import { VTOPProvider } from '../contexts/vtop-context'

test('a saved chat keeps the calls of tools that no longer exist', () => {
  const message = fromStored({
    id: 'a1',
    role: 'assistant',
    content: 'Students generally prefer newer blocks.',
    toolInvocations: ['searchRedditKnowledge', 'getRedditOverview'].map(toolName => ({
      toolCallId: toolName,
      toolName,
      args: {},
      result: { success: true, response: 'Q and R blocks are recommended.' },
      state: 'result',
    })),
  })
  assert.deepEqual(
    messageTools(message).map(tool => tool.toolName),
    ['searchRedditKnowledge', 'getRedditOverview']
  )
})

test('retired tool parts resolve to the generic fallback and render without crashing', () => {
  const cases: Array<{
    toolName: string
    result: unknown
    expectedType: 'general' | 'error'
    expectedText: string
  }> = [
    {
      toolName: 'searchRedditKnowledge',
      result: {
        success: true,
        response: 'Q and R blocks are frequently recommended.',
        sources: [{ title: 'Hostel tier list', url: 'https://example.com/thread/1' }],
        message: 'Found 1 relevant discussion',
      },
      expectedType: 'general',
      expectedText: 'Q and R blocks are frequently recommended.',
    },
    {
      toolName: 'searchRedditWithContext',
      result: {
        success: false,
        error: 'Service unavailable',
        message: 'Unable to access archived community search.',
      },
      expectedType: 'error',
      expectedText: 'Unable to access archived community search.',
    },
    {
      toolName: 'getRedditOverview',
      result: {
        success: true,
        summary: 'Tracking 42 posts and 100 comments.',
        trending: ['FFCS tips'],
      },
      expectedType: 'general',
      expectedText: 'Tracking 42 posts and 100 comments.',
    },
    {
      toolName: 'retiredUnknownTool',
      result: null,
      expectedType: 'general',
      expectedText: 'null',
    },
  ]

  for (const { toolName, result, expectedType, expectedText } of cases) {
    const config = getArtifactConfig(result, toolName)
    assert.ok(config, `expected generic fallback config for ${toolName}`)
    assert.equal(config.type, expectedType)

    const cardHtml = renderToStaticMarkup(React.createElement(GeneralCard, { data: config.data }))
    assert.ok(
      cardHtml.includes(expectedText),
      `expected rendered fallback card for ${toolName} to include "${expectedText}"`
    )

    const wrapperHtml = renderToStaticMarkup(
      React.createElement(
        VTOPProvider,
        null,
        React.createElement(ToolCallDisplay, {
          toolCalls: [{ toolCallId: `id-${toolName}`, toolName, result, state: 'result' }],
        })
      )
    )
    assert.equal(typeof wrapperHtml, 'string')
  }
})
