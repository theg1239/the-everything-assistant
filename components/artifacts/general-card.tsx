'use client'

import { webUrl } from '@/lib/output-url'
import React from 'react'
import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { asArray, asRecord, asText, type TextValue } from './artifact-data'

export function GeneralCard({ data }: { data: unknown }) {
  const record = asRecord(data)
  const message = asText(record.message)
  const indexId = asText(record.indexId)
  const answer =
    typeof record.answer === 'string' && record.answer.trim().length > 0
      ? record.answer
      : typeof record.response === 'string' && record.response.trim().length > 0
        ? record.response
        : typeof record.summary === 'string' && record.summary.trim().length > 0
          ? record.summary
          : undefined
  const sources = asArray(record.sources)
  const course = asText(record.course)
  const examType = asText(record.examType)
  const year = asText(record.year)
  const totalIndexed = record.totalIndexed
  const hasIndex = indexId !== undefined
  const hasAnswer = answer !== undefined
  const hasSources = sources.length > 0

  const copy = async (text?: TextValue) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(String(text))
    } catch {}
  }

  return (
    <Card className="hover:shadow-md transition-shadow">
      <CardContent className="p-4 space-y-3">
        {message && (
          <div className="text-sm text-foreground/90 whitespace-pre-wrap break-words">
            {message}
          </div>
        )}

        {hasIndex && (
          <div className="flex items-center gap-2 text-sm">
            <span className="px-2 py-1 rounded bg-muted border border-border/50 font-mono break-all">
              {String(indexId)}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => copy(indexId)}
            >
              <Copy className="h-3.5 w-3.5 mr-1" /> copy indexId
            </Button>
          </div>
        )}

        {(course || examType || year || asText(totalIndexed)) && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-muted-foreground">
            {course && (
              <div>
                <span className="font-medium text-foreground/80">course:</span> {course}
              </div>
            )}
            {examType && (
              <div>
                <span className="font-medium text-foreground/80">exam:</span> {examType}
              </div>
            )}
            {year && (
              <div>
                <span className="font-medium text-foreground/80">year:</span> {year}
              </div>
            )}
            {typeof totalIndexed !== 'undefined' && (
              <div>
                <span className="font-medium text-foreground/80">indexed:</span>{' '}
                {asText(totalIndexed)}
              </div>
            )}
          </div>
        )}

        {hasAnswer && (
          <div className="p-3 rounded border border-border/40 bg-card/40">
            <div className="text-sm leading-relaxed whitespace-pre-wrap break-words">{answer}</div>
          </div>
        )}

        {hasSources && (
          <div>
            <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1">
              sources
            </div>
            <div className="space-y-1">
              {sources.map(asRecord).map((source, idx) => (
                <a
                  key={idx}
                  href={webUrl(source.url) || webUrl(source.link)}
                  target="_blank"
                  rel="noreferrer"
                  className="block p-2 rounded border border-border/40 hover:border-primary/40 hover:bg-primary/5 transition-colors text-xs break-words"
                >
                  {asText(source.title) || asText(source.url) || asText(source.link) || 'source'}
                </a>
              ))}
            </div>
          </div>
        )}

        {!hasIndex && !hasAnswer && !hasSources && (
          <pre className="text-xs text-muted-foreground whitespace-pre-wrap overflow-x-auto">
            {JSON.stringify(data, null, 2)}
          </pre>
        )}
      </CardContent>
    </Card>
  )
}
