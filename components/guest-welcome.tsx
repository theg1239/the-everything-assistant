'use client'

import { memo } from 'react'

/**
 * Stable, server-rendered guest first screen:
 * - One short line explaining what this is
 * - 4 suggestions every guest can genuinely get answered (exam pattern,
 *   past paper by course code, mess menu, campus/policy)
 * Zero randomness or post-mount swap -> zero hydration mismatch or layout shift.
 */

export const GUEST_SUGGESTIONS = [
  'explain the CAT and FAT exam pattern',
  'find past papers for BCSE302L',
  "what's today's mess menu?",
  'explain the FFCS grading system at VIT',
] as const

export const GuestWelcomeHeader = memo(function GuestWelcomeHeader() {
  return (
    <div className="flex flex-col items-center justify-center text-center px-4 pt-2 pb-1 max-w-2xl mx-auto">
      <h1 className="text-3xl sm:text-4xl font-light tracking-tight text-foreground">
        the everything assistant
      </h1>
      <p className="mt-2 text-sm sm:text-[15px] text-muted-foreground leading-relaxed">
        VIT Vellore answers — exams, past papers, mess menu, and campus life.
      </p>
    </div>
  )
})

interface GuestSuggestionsProps {
  onQuestionClick: (question: string) => void
  disabled?: boolean
}

export const GuestSuggestions = memo(function GuestSuggestions({
  onQuestionClick,
  disabled = false,
}: GuestSuggestionsProps) {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-2xl mx-auto px-4"
      role="group"
      aria-label="Suggested questions"
    >
      {GUEST_SUGGESTIONS.map(question => (
        <button
          key={question}
          type="button"
          disabled={disabled}
          onClick={() => onQuestionClick(question)}
          className="min-h-[44px] w-full rounded-xl border border-border/80 dark:border-white/12 bg-card/70 dark:bg-card/60 px-4 py-2.5 text-left text-sm font-normal text-foreground/90 select-none touch-manipulation transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none [@media(hover:hover)_and_(pointer:fine)]:hover:bg-accent/70 [@media(hover:hover)_and_(pointer:fine)]:hover:border-border [@media(hover:hover)_and_(pointer:fine)]:hover:text-foreground"
        >
          {question}
        </button>
      ))}
    </div>
  )
})
