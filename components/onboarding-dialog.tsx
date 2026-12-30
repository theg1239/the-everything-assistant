'use client'

import { useRef, useState, type KeyboardEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { CampusWalk, type Stop } from '@/components/campus-walk'
import { X } from '@/components/icons'
import { CHAT_COMPOSER_INPUT_ID } from '@/lib/stores/chat-input-store'

const steps = [
  {
    title: 'welcome to the everything assistant',
    text: 'one place to ask about anything on campus.',
    stop: 'tower',
    examples: ['what can you do?', 'how do CAT and FAT exams work?', 'where is SJT?'],
  },
  {
    title: 'vtop made simple',
    text: 'marks, attendance, timetable and course files, just by asking.',
    stop: 'block',
    examples: ['check my attendance', 'what classes do i have tomorrow?', 'show my marks'],
  },
  {
    title: 'past papers at your fingertips',
    text: 'search every paper by course, exam or year and read it next to the chat.',
    stop: 'library',
    examples: ['cat1 papers for database systems', 'calculus fat papers', 'BCSE302L past papers'],
  },
  {
    title: 'campus life made easy',
    text: 'mess menus, holidays, exam dates and faculty.',
    stop: 'mess',
    examples: ['what’s for dinner tonight?', 'is there a holiday next week?', 'when is CAT 2?'],
  },
  {
    title: 'secure and private',
    text: 'your VTOP password is encrypted, and you can unlink it whenever you like.',
    stop: 'gate',
    examples: ['how is my password stored?', 'how do i unlink VTOP?'],
  },
  {
    title: 'a hub that studies with you',
    text: 'it writes pages for your courses, with practice you can work through.',
    stop: 'room',
    examples: ['help me plan revision for CAT 1', 'explain normalisation with an example'],
  },
  { title: 'ready to get started?', text: 'ask your first question.', stop: 'road', examples: [] },
] as const satisfies { title: string; text: string; stop: Stop; examples: readonly string[] }[]

function fillComposer(text: string) {
  const textarea = document.getElementById(CHAT_COMPOSER_INPUT_ID)
  if (!(textarea instanceof HTMLTextAreaElement)) return
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
  setter?.call(textarea, text)
  textarea.dispatchEvent(new Event('input', { bubbles: true }))
  textarea.focus()
}

export function OnboardingDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  return (
    <Dialog.Root open={isOpen} onOpenChange={open => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="shade fixed inset-0 z-50 bg-black/60" />
        <Tour close={onClose} />
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Tour({ close }: { close: () => void }) {
  const [{ at, way }, move] = useState({ at: 0, way: 1 })
  const touch = useRef(0)
  const step = steps[at]!
  const last = at === steps.length - 1
  const go = (to: number) => {
    if (to >= 0 && to < steps.length && to !== at) move({ at: to, way: Math.sign(to - at) })
  }
  const finish = (question?: string) => {
    localStorage.setItem('onboarding-completed', 'true')
    window.dispatchEvent(new CustomEvent('onboardingCompleted'))
    close()
    if (question) setTimeout(() => fillComposer(question), 50)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') go(at + 1)
    if (event.key === 'ArrowLeft') go(at - 1)
  }
  return (
    <Dialog.Content
      className="tour fixed inset-0 z-50 text-foreground outline-none sm:m-auto sm:h-[min(540px,88dvh)] sm:w-[min(640px,94vw)]"
      data-way={way > 0 ? 'on' : 'back'}
      onKeyDown={onKeyDown}
      onOpenAutoFocus={event => {
        event.preventDefault()
        ;(event.currentTarget as HTMLElement).focus()
      }}
      onEscapeKeyDown={() => finish()}
      onPointerDownOutside={() => finish()}
      onTouchStart={event => {
        touch.current = event.touches[0]?.clientX ?? 0
      }}
      onTouchEnd={event => {
        const moved = (event.changedTouches[0]?.clientX ?? 0) - touch.current
        if (Math.abs(moved) > 50) go(at - Math.sign(moved))
      }}
    >
      <div className="flex h-full flex-col overflow-hidden bg-background sm:rounded-[28px] sm:bg-popover sm:shadow-float dark:sm:bg-background">
        <div className="relative min-h-0 flex-1 sm:h-[44%] sm:flex-none">
          <CampusWalk at={step.stop} />
          <button
            type="button"
            aria-label="close tutorial"
            onClick={() => finish()}
            className="absolute right-3 top-[max(12px,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full text-muted-foreground transition-colors duration-150 hover:text-foreground"
          >
            <X size={18} />
          </button>
        </div>
        <div className="flex h-[23.25rem] max-h-[62%] flex-col px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-7 sm:h-auto sm:max-h-none sm:min-h-0 sm:flex-1 sm:px-9 sm:pb-4 sm:pt-6">
          <div key={at} className="tour-step min-h-0 flex-1 overflow-y-auto">
            <Dialog.Title className="text-[1.625rem] font-light leading-tight tracking-[-.025em] text-balance">
              {step.title}
            </Dialog.Title>
            <Dialog.Description className="mt-2 text-muted-foreground text-pretty">
              {step.text}
            </Dialog.Description>
            <div className="mt-5 flex flex-wrap gap-2">
              {step.examples.map(example => (
                <button
                  key={example}
                  type="button"
                  onClick={() => finish(example)}
                  className="min-h-10 rounded-full border px-4 max-sm:[&:nth-child(n+3)]:hidden text-sm text-muted-foreground transition-colors duration-150 hover:border-primary/60 hover:text-foreground"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col items-center gap-1 pt-2 sm:flex-row sm:justify-between sm:pt-3">
            <div className="flex sm:-ml-2">
              {steps.map((item, i) => (
                <button
                  key={item.title}
                  type="button"
                  aria-label={`step ${i + 1}, ${item.title}`}
                  aria-current={i === at ? 'step' : undefined}
                  onClick={() => go(i)}
                  className="tour-dot grid h-11 w-6 place-items-center"
                >
                  <span />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => (last ? finish() : go(at + 1))}
              className="min-h-[3.25rem] w-full rounded-2xl bg-primary px-5 font-medium sm:min-h-11 sm:w-auto sm:rounded-xl sm:text-sm text-primary-foreground"
            >
              {last ? 'get started' : 'next'}
            </button>
          </div>
        </div>
      </div>
    </Dialog.Content>
  )
}
