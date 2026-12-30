'use client'

import { Bones, Busy } from '@/components/ui/pending'
import React, { useState, useMemo, useEffect, useRef } from 'react'
import { sendFeedback } from '@/app/actions/feedback'
import { Entry, field, primary } from './controls'
import { toast } from 'sonner'
import { readJson } from '@/lib/http'
import { errorMessage } from '@/components/narrow'
import {
  type FeedbackRequest,
  knowledgeChunksResponseSchema,
  type KnowledgeChunk,
} from '@/types/api/feedback'

type View = 'menu' | 'contribute' | 'feedback'

export function FeedbackSection({ view, setView }: { view: View; setView: (page: View) => void }) {
  const fetchController = useRef<AbortController | null>(null)
  useEffect(() => () => fetchController.current?.abort(), [])

  const [knowledgeChunks, setKnowledgeChunks] = useState<KnowledgeChunk[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedbackTitle, setFeedbackTitle] = useState('')
  const [feedbackBody, setFeedbackBody] = useState('')
  const [newChunks, setNewChunks] = useState<string[]>([])
  const [allChunksText, setAllChunksText] = useState('')

  const handleFetchAndSetView = async () => {
    if (knowledgeChunks.length || newChunks.length) return setView('contribute')
    setIsLoading(true)
    setError(null)
    setView('contribute')
    try {
      fetchController.current?.abort()
      const controller = new AbortController()
      fetchController.current = controller
      const response = await fetch('/api/knowledge', { signal: controller.signal })
      if (!response.ok) {
        throw new Error('Failed to fetch knowledge base.')
      }
      const data = await readJson(response, knowledgeChunksResponseSchema)
      setKnowledgeChunks(data)
      const combinedText = data
        .map((chunk: KnowledgeChunk) => chunk.chunk.trim())
        .join('\n\n---\n\n')
      setAllChunksText(combinedText)
    } catch (err) {
      if (fetchController.current?.signal.aborted) return
      setError(errorMessage(err) ?? 'could not complete the request')
    } finally {
      setIsLoading(false)
    }
  }

  const editedChunks = useMemo(() => {
    const chunks = allChunksText.split(/\n\s*---\s*\n/).map(chunk => chunk.trim())
    return knowledgeChunks.flatMap(({ id, chunk, metadata }, index) =>
      chunks[index] !== undefined && chunks[index] !== chunk.trim()
        ? [{ id, original: chunk, new: chunks[index], metadata }]
        : []
    )
  }, [allChunksText, knowledgeChunks])

  const submit = async (input: FeedbackRequest) => {
    const result = await sendFeedback(input)
    if (result.ok) return result.data
    if (result.code === 'limited') throw new Error('Hourly limit reached. Try again later.')
    if (result.code === 'invalid')
      throw new Error('Check the title and keep the submission under 60,000 characters.')
    throw new Error('Submission failed. Try again later.')
  }

  const handleAddChunk = () => {
    setNewChunks(prev => [...prev, ''])
  }

  const handleNewChunkChange = (index: number, value: string) => {
    const updated = [...newChunks]
    updated[index] = value
    setNewChunks(updated)
  }

  const handleRemoveNewChunk = (index: number) => {
    setNewChunks(prev => prev.filter((_, i) => i !== index))
  }

  const handleSubmitContribution = async () => {
    setIsSubmitting(true)
    setError(null)
    const editedChunksBody =
      editedChunks.length > 0
        ? `### Edited Chunks\n\n${editedChunks
            .map(
              (c, index) =>
                `**Knowledge #${index + 1} (ID: ${c.id})**\n*Metadata: ${JSON.stringify(
                  c.metadata
                )}*\n\n**--- Original ---**\n${c.original}\n\n**--- New ---**\n${c.new}`
            )
            .join('\n\n---\n')}`
        : ''

    const newChunksBody =
      newChunks.filter(c => c.trim() !== '').length > 0
        ? `### New Knowledge Suggestions\n\n${newChunks
            .filter(c => c.trim() !== '')
            .map((c, index) => `**Suggestion #${index + 1}**\n${c}`)
            .join('\n\n---\n')}`
        : ''

    const body = [editedChunksBody, newChunksBody].filter(Boolean).join('\n\n<br/>\n\n')

    try {
      const result = await submit({
        type: 'contribution',
        contribution: { title: 'Knowledge Base Update', body },
      })
      toast.success('Contribution submitted!', {
        description: result.issueUrl,
      })
      setNewChunks([])
      setKnowledgeChunks([])
      setAllChunksText('')
      setView('menu')
    } catch (err) {
      setError(errorMessage(err) ?? 'could not complete the request')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSubmitFeedback = async () => {
    if (!feedbackTitle || !feedbackBody) {
      toast.error('Enter a title and description.')
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      const result = await submit({ type: 'feedback', title: feedbackTitle, body: feedbackBody })
      toast.success('Feedback submitted!', {
        description: result.issueUrl,
      })
      setFeedbackTitle('')
      setFeedbackBody('')
      setView('menu')
    } catch (err) {
      setError(errorMessage(err) ?? 'could not complete the request')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (view === 'menu')
    return (
      <div className="divide-y divide-border">
        <Entry id="open-report" onClick={() => setView('feedback')}>
          submit feedback
        </Entry>
        <Entry id="open-contribution" onClick={handleFetchAndSetView}>
          suggest knowledge
        </Entry>
      </div>
    )
  const report = view === 'feedback'
  return (
    <div className="space-y-4 [&_label]:grid [&_label]:gap-1.5">
      {report ? (
        <>
          <label>
            title
            <input
              className={field}
              id="feedback-title"
              value={feedbackTitle}
              onChange={e => setFeedbackTitle(e.target.value)}
            />
          </label>
          <label>
            description
            <textarea
              id="feedback-body"
              className={field}
              rows={7}
              value={feedbackBody}
              onChange={e => setFeedbackBody(e.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          {isLoading ? (
            <Bones of="knowledge" widths={[34, 92, 85, 61]} className="py-4" />
          ) : knowledgeChunks.length ? (
            <label>
              edit existing knowledge
              <textarea
                className={field}
                rows={8}
                value={allChunksText}
                onChange={e => setAllChunksText(e.target.value)}
              />
            </label>
          ) : (
            <p>no existing entries</p>
          )}
          {newChunks.map((chunk, i) => (
            <div key={i}>
              <label>
                suggestion {i + 1}
                <textarea
                  rows={3}
                  className={field}
                  value={chunk}
                  onChange={e => handleNewChunkChange(i, e.target.value)}
                />
              </label>
              <button
                className="min-h-[2.75rem] text-destructive"
                onClick={() => handleRemoveNewChunk(i)}
              >
                remove suggestion
              </button>
            </div>
          ))}
          <button className="min-h-[2.75rem] text-primary" onClick={handleAddChunk}>
            add suggestion
          </button>
        </>
      )}
      <p className="text-sm text-muted-foreground">
        submissions may be public. leave out personal details.
      </p>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <button
        className={primary}
        onClick={report ? handleSubmitFeedback : handleSubmitContribution}
        disabled={
          isSubmitting ||
          (report
            ? !feedbackBody.trim() || !feedbackTitle.trim()
            : !editedChunks.length && !newChunks.some(c => c.trim()))
        }
      >
        <Busy on={isSubmitting}>{report ? 'submit feedback' : 'submit contribution'}</Busy>
      </button>
    </div>
  )
}
