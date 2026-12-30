import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  legacyMessagesToUiMessages,
  uiMessagesToLegacyMessages,
  type LegacyMessage,
} from '../lib/ai-message-conversion'
import { getArtifactConfig, ToolCallDisplay } from '../components/tool-call-display'
import { GeneralCard } from '../components/artifacts/general-card'
import { VTOPProvider } from '../contexts/vtop-context'

test('saved chats with retired tool invocations round-trip between legacy and UI formats', () => {
  const saved: LegacyMessage[] = [
    { id: 'u1', role: 'user', content: 'what do students say about hostels?' },
    {
      id: 'a1',
      role: 'assistant',
      content: 'Students generally prefer newer blocks.',
      toolInvocations: [
        {
          toolCallId: 'legacy-1',
          toolName: 'searchRedditKnowledge',
          args: { query: 'best hostels' },
          result: {
            success: true,
            response: 'Q and R blocks are frequently recommended.',
            sources: [{ title: 'Hostel tier list', url: 'https://example.com/thread/1' }],
            message: 'Found 1 relevant discussion',
          },
          state: 'result',
        },
        {
          toolCallId: 'legacy-2',
          toolName: 'getRedditOverview',
          args: {},
          result: {
            success: true,
            summary: 'Tracking community discussions.',
            trending: ['FFCS tips'],
          },
          state: 'result',
        },
      ],
    },
  ]

  const ui = legacyMessagesToUiMessages(saved)
  const roundTripped = uiMessagesToLegacyMessages(ui)
  assert.equal(roundTripped.length, 2)
  assert.equal(roundTripped[1]?.toolInvocations?.length, 2)
  assert.equal(roundTripped[1]?.toolInvocations?.[0]?.toolName, 'searchRedditKnowledge')
  assert.equal(roundTripped[1]?.toolInvocations?.[1]?.toolName, 'getRedditOverview')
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

    // ToolCallDisplay itself renders the message's retired tool part without throwing.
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
