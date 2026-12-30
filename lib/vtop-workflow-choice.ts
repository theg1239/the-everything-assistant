import * as z from 'zod'
import { VTOP_COMMANDS } from './vtop-proxy'

/** Window event the workflow card dispatches; the chat interface answers it with a direct call. */
export const VTOP_WORKFLOW_CHOICE_EVENT = 'vtopWorkflowChoice'

/**
 * A choice made in the workflow card: continue `continuation` with `choice` (option id(s),
 * input value, or confirm boolean). `display` is the user-visible message recorded in the chat.
 */
export const vtopWorkflowChoiceSchema = z.object({
  command: z.enum(VTOP_COMMANDS),
  continuation: z.string().min(1),
  choice: z.union([z.string(), z.number().int(), z.boolean(), z.array(z.string())]),
  display: z.string().min(1),
})
export type VtopWorkflowChoice = z.infer<typeof vtopWorkflowChoiceSchema>
