'use client'

import { useState, useEffect, useCallback } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { CHAT_COMPOSER_INPUT_ID } from '@/lib/stores/chat-input-store'
import { cn } from '@/lib/utils'

interface OnboardingDialogProps {
  isOpen: boolean
  onClose: () => void
}

interface OnboardingStep {
  id: string
  title: string
  description: string
  examples?: string[]
}

const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: 'ask',
    title: 'ask about campus',
    description:
      'search past papers, check the mess menu, and look up attendance, marks, timetables, and grades from one chat.',
    examples: [
      'find BCSE302L past papers',
      'what is on the mess menu today',
      'show my attendance',
    ],
  },
  {
    id: 'vtop',
    title: 'link vtop',
    description:
      'your VTOP password is encrypted on the server. unlink it in settings.',
  },
  {
    id: 'hub',
    title: 'open the hub',
    description:
      'use the hub to see your next class, attendance projections, mess menu, and past papers directly.',
  },
]

function fillComposerDraft(text: string) {
  const textarea = document.getElementById(CHAT_COMPOSER_INPUT_ID)
  if (!(textarea instanceof HTMLTextAreaElement)) return
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
  setter?.call(textarea, text)
  textarea.dispatchEvent(new Event('input', { bubbles: true }))
  textarea.focus()
}

export function OnboardingDialog({ isOpen, onClose }: OnboardingDialogProps) {
  const [currentStep, setCurrentStep] = useState(0)

  const totalSteps = ONBOARDING_STEPS.length
  const step = ONBOARDING_STEPS[currentStep] ?? ONBOARDING_STEPS[0]!
  const isFirst = currentStep === 0
  const isLast = currentStep === totalSteps - 1

  useEffect(() => {
    if (isOpen) {
      setCurrentStep(0)
    }
  }, [isOpen])

  const completeAndClose = useCallback(() => {
    localStorage.setItem('onboarding-completed', 'true')
    window.dispatchEvent(new CustomEvent('onboardingCompleted'))
    onClose()
  }, [onClose])

  const nextStep = useCallback(() => {
    setCurrentStep(prev => (prev < totalSteps - 1 ? prev + 1 : prev))
  }, [totalSteps])

  const prevStep = useCallback(() => {
    setCurrentStep(prev => (prev > 0 ? prev - 1 : prev))
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        nextStep()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        prevStep()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, nextStep, prevStep])

  const handleSelectExample = (example: string) => {
    completeAndClose()
    window.setTimeout(() => fillComposerDraft(example), 50)
  }

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && completeAndClose()} modal={true}>
      <DialogContent data-allow-touch-scroll className="space-sheet max-h-[85dvh] w-[calc(100vw-32px)] max-w-[480px] overflow-y-auto rounded-[24px] border-0 bg-popover p-6 text-foreground shadow-float [&>button]:size-11">
        <div className="space-y-4">
          <div className="flex items-center justify-between pr-8">
            <span className="text-[.8125rem] text-muted-foreground tabular-nums">
              {currentStep + 1} / {totalSteps}
            </span>
          </div>

          <div className="space-y-2">
            <DialogTitle className="text-[1.375rem] font-semibold leading-[1.25] tracking-[-0.02em] text-foreground">
              {step.title}
            </DialogTitle>
            <DialogDescription className="text-[.9375rem] leading-[1.45] text-muted-foreground">
              {step.description}
            </DialogDescription>
          </div>

          {step.examples && (
            <div className="divide-y divide-border border-t border-border">
              {step.examples.map(example => (
                <button
                  key={example}
                  type="button"
                  onClick={() => handleSelectExample(example)}
                  className="w-full min-h-[44px] py-2.5 flex items-center justify-between gap-3 text-left text-[.9375rem] text-foreground hover:bg-secondary/50 transition-colors duration-150"
                >
                  <span>{example}</span>
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
            <div className="flex items-center" role="tablist" aria-label="Tutorial steps">
              {ONBOARDING_STEPS.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={index === currentStep}
                  aria-label={`Step ${index + 1} of ${totalSteps}: ${item.title}`}
                  onClick={() => setCurrentStep(index)}
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span
                    className={cn(
                      'block h-2 rounded-full transition-colors duration-150',
                      index === currentStep
                        ? 'w-5 bg-primary'
                        : 'w-2 bg-border hover:bg-muted-foreground/60'
                    )}
                  />
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              {!isFirst && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={prevStep}
                  className="min-h-[44px] px-4 rounded-[10px] border-border text-[.9375rem]"
                >
                  back
                </Button>
              )}
              {isLast ? (
                <Button
                  type="button"
                  onClick={completeAndClose}
                  className="min-h-[44px] px-5 rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 text-[.9375rem] font-medium"
                >
                  done
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={nextStep}
                  className="min-h-[44px] px-5 rounded-[10px] bg-primary text-primary-foreground hover:bg-primary/90 text-[.9375rem] font-medium"
                >
                  next
                </Button>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
