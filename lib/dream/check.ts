import { z } from 'zod'
import { checkPage, fillFacts, parsePage, type Facts } from '../pages/page'

export const letter = z.strictObject({
  subject: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[^\r\n]+$/),
  body: z.string().trim().min(1).max(6000),
})
export type Letter = z.infer<typeof letter>

export function checkDraft(body: string, facts: Facts, links?: ReadonlySet<string>) {
  const errors = checkPage(body, facts, links)
  if (/!\[|<Result\b/.test(body)) errors.push('no remote images or chat results')
  return errors
}

export function checkLetter(mail: Letter, facts: Facts) {
  const source = mail.subject + '\n' + mail.body
  const errors = checkDraft(source, facts)
  const text = fillFacts(source, facts)
  if (/\{\w+_in\}/.test(source)) errors.push('use the date and time, not the time left')
  if (/<[a-z]|(?:```|~~~)sketch|https?:|www\.|\]\(|\b\S+@\S+/i.test(text))
    errors.push('email must be plain Markdown without links or parts')
  if (text.split('\n')[0]!.length > 250) errors.push('shorten the subject')
  return { errors, text }
}

export function preview(body: string, facts: Facts) {
  const { blocks, inputs } = parsePage(body, facts)
  return blocks
    .map(block =>
      block.kind === 'part' && block.tag !== 'Columns'
        ? block.plain(inputs)
        : block.kind === 'sketch'
          ? block.alt
          : block.kind === 'part'
            ? block.children
                .map(child => (child.kind === 'part' ? child.plain(inputs) : child.text))
                .join('\n')
            : block.text
    )
    .join('\n')
}
