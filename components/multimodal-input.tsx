'use client'

import type React from 'react'
import { toast } from 'sonner'
import { useRef, useEffect, useLayoutEffect, useCallback, memo, useState } from 'react'
import { ArrowUp, Bulb, Paperclip, Stop, X } from '@/components/icons'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { warmChatMarkdown } from './chat-markdown'
import { FileTile } from '@/components/file-tile'
import { answerText } from '@/lib/answers/parse'
import { useFileDrop } from '@/hooks/use-file-drop'
import { isOldWord, isWord } from '@/lib/word-type'
import type { DraftFile } from '@/hooks/use-uploads'
import { useStore } from 'zustand'
import type { ChatInputStore } from '@/lib/stores/chat-input-store'

type RecentMessage = { role: 'user' | 'assistant'; content: string }

const MAX_FILES = 6
const NO_FILES: DraftFile[] = []

interface MultimodalInputProps {
  inChat: boolean
  inputId: string
  inputStore: ChatInputStore
  handleSubmit: (e: React.FormEvent<HTMLFormElement>) => void
  isLoading: boolean
  promptHistory?: string[]
  placeholder?: string
  className?: string
  stop?: () => void
  maxLength?: number
  autoFocus?: boolean
  showAttachments?: boolean
  getRecentMessages?: () => RecentMessage[]
  disabled?: boolean
  files?: DraftFile[]
  onSelectFiles?: (files: File[]) => void
  onRemoveFile?: (id: string) => void
  allowAttachments?: boolean
  thinkHarder?: boolean
  onThinkHarderChange?: (value: boolean) => void
  isSignedIn?: boolean
  quotedText?: string | null
  onClearQuote?: () => void
  onInteract?: () => void
}

const PureMultimodalInput = ({
  inputId,
  inputStore,
  inChat,
  handleSubmit,
  isLoading,
  promptHistory = [],
  placeholder = 'ask anything...',
  className,
  stop,
  maxLength = 1000,
  autoFocus = true,
  showAttachments = true,
  getRecentMessages,
  disabled = false,
  files = NO_FILES,
  onSelectFiles,
  onRemoveFile,
  allowAttachments = true,
  thinkHarder = false,
  onThinkHarderChange,
  isSignedIn = false,
  quotedText,
  onClearQuote,
  onInteract,
}: MultimodalInputProps) => {
  const input = useStore(inputStore, state => state.input)
  const setInput = useStore(inputStore, state => state.setInput)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const autoFocusing = useRef(false)
  const [isFocused, setIsFocused] = useState(false)
  const [historyIndex, setHistoryIndex] = useState<number>(-1)
  const [ghostSuggestion, setGhostSuggestion] = useState('')
  const autocomplete = useRef<AbortController | null>(null)
  const ghostRef = useRef<HTMLSpanElement>(null)

  const safeInput = input ?? ''
  const inputDisabled = disabled || isLoading
  const ready = (!!safeInput.trim() || files.length > 0) && files.every(file => file.url)

  const adjustHeight = useCallback(() => {
    if (textareaRef.current && !CSS.supports('field-sizing', 'content')) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight + 2, 128)}px`
    }
  }, [])

  const resetHeight = useCallback(() => {
    if (textareaRef.current && !CSS.supports('field-sizing', 'content')) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = ''
    }
  }, [])

  useEffect(() => {
    if (textareaRef.current) {
      adjustHeight()
      if (textareaRef.current === document.activeElement || inputStore.getState().input) {
        warmChatMarkdown()
      }
      if (
        autoFocus &&
        window.innerWidth >= 768 &&
        !document.querySelector('a:focus-visible, button:focus-visible')
      ) {
        autoFocusing.current = true
        textareaRef.current.focus()
        autoFocusing.current = false
      }
    }
  }, [adjustHeight, autoFocus, inputStore])

  useEffect(() => {
    const handleResize = () => {
      adjustHeight()
    }

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [adjustHeight])

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!document.hidden && textareaRef.current) {
        setTimeout(adjustHeight, 100)
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [adjustHeight])

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      if (inputDisabled) return
      const value = e.target.value
      if (maxLength && value.length <= maxLength) {
        warmChatMarkdown()
        onInteract?.()
        setHistoryIndex(-1)
        setInput(value)
        setGhostSuggestion('')
        autocomplete.current?.abort()
        adjustHeight()
      }
    },
    [setInput, adjustHeight, maxLength, inputDisabled, onInteract]
  )

  useLayoutEffect(() => {
    const ghost = ghostRef.current
    const room = ghost?.offsetParent?.clientHeight
    if (!ghost || !room || ghost.offsetTop + ghost.offsetHeight <= room) return
    setGhostSuggestion(text => text.replace(/\s*\S+$/, ''))
  }, [ghostSuggestion])

  const acceptSuggestion = useCallback(() => {
    if (!ghostSuggestion) return
    const nextValue = `${safeInput}${ghostSuggestion}`
    setHistoryIndex(-1)
    setInput(nextValue)
    setGhostSuggestion('')
    requestAnimationFrame(() => {
      adjustHeight()
      const el = textareaRef.current
      if (el) {
        const len = nextValue.length
        el.selectionStart = len
        el.selectionEnd = len
        el.focus()
      }
    })
  }, [ghostSuggestion, safeInput, setInput, adjustHeight])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (inputDisabled) return
      if (e.nativeEvent.isComposing || e.keyCode === 229) return

      const caretAtEnd =
        textareaRef.current &&
        textareaRef.current.selectionStart === safeInput.length &&
        textareaRef.current.selectionEnd === safeInput.length

      const isTabAccept = e.key === 'Tab' && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey
      const isArrowAccept =
        e.key === 'ArrowRight' && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey

      if (ghostSuggestion && caretAtEnd && (isTabAccept || isArrowAccept)) {
        e.preventDefault()
        acceptSuggestion()
        return
      }

      if (
        (e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
        !e.shiftKey &&
        !e.altKey &&
        !e.metaKey &&
        !e.ctrlKey &&
        promptHistory.length
      ) {
        const recalling = historyIndex >= 0 && input === promptHistory[historyIndex]
        if (!recalling && (input || e.key === 'ArrowDown')) return
        e.preventDefault()
        const current = recalling ? historyIndex : promptHistory.length
        const next = e.key === 'ArrowUp' ? Math.max(0, current - 1) : current + 1
        setHistoryIndex(next < promptHistory.length ? next : -1)
        setInput(promptHistory[next] ?? '')
        requestAnimationFrame(() => {
          adjustHeight()
          const el = textareaRef.current
          if (el) el.setSelectionRange(el.value.length, el.value.length)
        })
        return
      }

      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        if (ready && !isLoading) {
          const form = e.currentTarget.form
          if (form) {
            const submitEvent = new Event('submit', { bubbles: true, cancelable: true })
            form.dispatchEvent(submitEvent)
          }
        }
      }
    },
    [
      input,
      ready,
      isLoading,
      promptHistory,
      historyIndex,
      adjustHeight,
      setInput,
      ghostSuggestion,
      safeInput,
      acceptSuggestion,
      inputDisabled,
    ]
  )

  const onSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      if (inputDisabled) return
      if (ready && !isLoading) {
        autocomplete.current?.abort()
        handleSubmit(e)
        setGhostSuggestion('')
        if (!inputStore.getState().input) {
          resetHeight()
        }
      }
    },
    [ready, isLoading, handleSubmit, resetHeight, inputStore, inputDisabled]
  )
  const characterCount = safeInput.length
  const showCharacterCount = Boolean(maxLength) && characterCount > 0
  const isNearLimit = Boolean(maxLength) && maxLength ? characterCount > maxLength * 0.8 : false

  const fileInputRef = useRef<HTMLInputElement>(null)

  const addFiles = useCallback(
    (picked: File[]) => {
      if (!onSelectFiles || !allowAttachments || inputDisabled) return
      const slots = Math.max(0, MAX_FILES - files.length)
      if (picked.length > slots) toast.error(`${MAX_FILES} files at a time`)
      if (slots) onSelectFiles(picked.slice(0, slots))
    },
    [onSelectFiles, allowAttachments, inputDisabled, files.length]
  )
  const dropping = useFileDrop(isSignedIn && allowAttachments && !!onSelectFiles, addFiles)

  const handlePaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      if (!onSelectFiles || !allowAttachments || inputDisabled) return
      const dt = e.clipboardData
      if (!dt) return

      const pastedFiles = Array.from(dt.items || [])
        .filter(item => item.kind === 'file')
        .map(item => item.getAsFile())
        .filter((file): file is File => Boolean(file))

      if (pastedFiles.length === 0 && dt.files?.length) {
        pastedFiles.push(...Array.from(dt.files))
      }

      const eligible = pastedFiles.filter(file => {
        const type = (file.type || '').toLowerCase()
        return (
          type.startsWith('image/') || type === 'application/pdf' || isWord(file) || isOldWord(file)
        )
      })

      if (!eligible.length) return

      if (!dt.getData('text')) e.preventDefault()
      addFiles(eligible)
    },
    [onSelectFiles, allowAttachments, inputDisabled, addFiles]
  )

  const handleFileButton = useCallback(() => {
    if (!onSelectFiles) return
    fileInputRef.current?.click()
  }, [onSelectFiles])

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const picked = Array.from(e.target.files ?? [])
      e.target.value = ''
      if (picked.length) addFiles(picked)
    },
    [addFiles]
  )

  useEffect(() => {
    const partial = safeInput.trim()
    const field = textareaRef.current
    setGhostSuggestion('')
    if (!isSignedIn || !isFocused || inputDisabled || partial.length < 6 || /[.!?]$/.test(partial))
      return
    if (field?.selectionStart !== safeInput.length || field.selectionEnd !== safeInput.length)
      return

    const controller = new AbortController()
    autocomplete.current = controller
    const { signal } = controller
    const timer = setTimeout(async () => {
      const recentMessages = (getRecentMessages?.() ?? []).slice(-6).map(({ role, content }) => ({
        role,
        content: (role === 'assistant' ? answerText(content) : content)
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 240),
      }))
      try {
        const response = await fetch('/autocomplete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ partial, recentMessages }),
          priority: 'low',
          signal,
        })
        const suggestion = response.ok ? await response.text() : ''
        if (!signal.aborted)
          setGhostSuggestion(/\s$/.test(safeInput) ? suggestion.trimStart() : suggestion)
      } catch {}
    }, 400)
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
    return () => controller.abort()
  }, [safeInput, isSignedIn, isFocused, inputDisabled, getRecentMessages])

  return (
    <div className={cn('relative w-full flex justify-center', className)}>
      <form
        onSubmit={onSubmit}
        className={inChat ? 'chat-form' : 'relative max-w-3xl w-full px-4'}
        aria-label="Chat composer"
      >
        <div className={inChat ? 'space-composer' : 'home-composer'}>
          {dropping && <div className="file-drop">drop files here</div>}
          {quotedText && (
            <div className="composer-quote">
              <div>
                {quotedText.split(/\n\s*\n/).map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </div>
              <button
                type="button"
                className="chat-icon"
                aria-label="remove quote"
                onClick={onClearQuote}
              >
                <X size={16} />
              </button>
            </div>
          )}
          {files.length > 0 && (
            <div className="file-row" role="list" aria-label="attached files">
              {files.map(file => (
                <FileTile key={file.id} file={file} onRemove={() => onRemoveFile?.(file.id)} />
              ))}
            </div>
          )}

          <div className={cn('relative flex-1', !inChat && !isSignedIn && 'pr-16')}>
            {ghostSuggestion && isFocused && !isLoading && (
              <div
                aria-hidden
                className="absolute inset-0 overflow-hidden px-2 py-2.5 text-base leading-6 whitespace-pre-wrap break-words text-muted-foreground/55 pointer-events-none"
              >
                <span className="invisible">{safeInput || ' '}</span>
                <span
                  ref={ghostRef}
                  className="pointer-events-auto cursor-text"
                  onMouseDown={e => e.preventDefault()}
                  onClick={acceptSuggestion}
                >
                  {ghostSuggestion}
                </span>
              </div>
            )}
            <Textarea
              id={inputId}
              ref={textareaRef}
              value={safeInput}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onPointerDown={() => {
                warmChatMarkdown()
                onInteract?.()
              }}
              onFocus={() => {
                if (!autoFocusing.current) {
                  warmChatMarkdown()
                  onInteract?.()
                }
                setIsFocused(true)
              }}
              onBlur={() => setIsFocused(false)}
              placeholder={placeholder}
              enterKeyHint="send"
              rows={1}
              className="block !max-h-32 min-h-11 w-full resize-none rounded-xl border-0 bg-transparent px-2 py-2.5 text-base leading-6 text-foreground placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:ring-offset-0"
              disabled={inputDisabled}
              autoComplete="off"
              maxLength={maxLength}
              aria-label="Message input"
              aria-describedby={
                isSignedIn && showCharacterCount && isNearLimit ? 'composer-charcount' : undefined
              }
            />
          </div>

          <div
            className={cn(
              'flex flex-wrap items-center gap-1 text-muted-foreground',
              !inChat && (isSignedIn ? 'p-2 pt-0' : 'absolute bottom-1 right-2')
            )}
          >
            {showAttachments && allowAttachments && (
              <>
                <button
                  type="button"
                  className="chat-icon"
                  onClick={handleFileButton}
                  disabled={inputDisabled || files.length >= MAX_FILES}
                  aria-label="attach files"
                >
                  <Paperclip size={18} />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={handleFileChange}
                  accept="image/*,application/pdf,.doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                />
              </>
            )}
            {isSignedIn && onThinkHarderChange && (
              <button
                type="button"
                className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-[.8125rem] hover:bg-secondary aria-pressed:text-primary"
                onClick={() => onThinkHarderChange(!thinkHarder)}
                disabled={inputDisabled}
                aria-pressed={thinkHarder}
              >
                <Bulb size={18} />
                <span className="max-[340px]:sr-only">think harder</span>
              </button>
            )}
            <div className="ml-auto flex items-center gap-2">
              {showCharacterCount && isSignedIn && isNearLimit && (
                <span className="text-[.8125rem] tabular-nums text-warning" id="composer-charcount">
                  {characterCount}/{maxLength}
                </span>
              )}
              <button
                key={isLoading ? 'stop' : 'send'}
                type={isLoading ? 'button' : 'submit'}
                disabled={!isLoading && (!ready || disabled)}
                onClick={isLoading ? stop : undefined}
                className="chat-send relative grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground transition-colors after:absolute after:-inset-1 disabled:bg-secondary disabled:text-muted-foreground"
                aria-label={isLoading ? 'Stop generating' : 'Send message'}
              >
                {isLoading ? <Stop size={16} fill="currentColor" /> : <ArrowUp size={19} />}
              </button>
            </div>
          </div>
        </div>

        <div className="h-0" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }} aria-hidden />
      </form>
    </div>
  )
}

export const MultimodalInput = memo(PureMultimodalInput)
