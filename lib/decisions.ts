import { decisionPrompt } from './prompts'
import { experimental_decide as decide, type Experimental_DecisionModel } from 'ai'

export const DEFAULT_DECISION_THRESHOLD = 0.8

const NO_CLEAR_MATCH = '__no_clear_match__'

const MAX_OPTIONS = 200

export interface DecisionOption {
  id: string
  label: string
  description?: string
}

export type PickOptionResult =
  | { status: 'picked'; id: string; probability: number }
  | {
      status: 'undecided'
      reason: 'no_clear_match' | 'low_confidence' | 'too_many_options' | 'error'
      probability?: number
    }

export interface PickOptionParams {
  request: string
  subject: string
  context?: string
  options: readonly DecisionOption[]
  threshold?: number
  model?: Experimental_DecisionModel
  abortSignal?: AbortSignal
}

export async function pickOption({
  request,
  subject,
  context,
  options,
  threshold = DEFAULT_DECISION_THRESHOLD,
  model,
  abortSignal,
}: PickOptionParams): Promise<PickOptionResult> {
  if (options.length === 0 || !request.trim())
    return { status: 'undecided', reason: 'no_clear_match' }
  if (options.length > MAX_OPTIONS) return { status: 'undecided', reason: 'too_many_options' }

  try {
    const result = await decide({
      model: model ?? (await import('./server-decision-model')).decisionModel(),
      ...decisionPrompt(subject, request, options, context),
      abortSignal,
      maxRetries: 1,
    })
    const answer = result.answers.pick
    if (answer.type !== 'choice' || answer.choice === NO_CLEAR_MATCH) {
      return { status: 'undecided', reason: 'no_clear_match' }
    }
    const probability = answer.probabilities?.[answer.choice]
    if (probability === undefined || probability < threshold) {
      return { status: 'undecided', reason: 'low_confidence', probability }
    }
    return { status: 'picked', id: answer.choice, probability }
  } catch (error) {
    console.warn('[decisions] pickOption failed; deferring to the chat model', error)
    return { status: 'undecided', reason: 'error' }
  }
}
