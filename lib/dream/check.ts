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
  if (/\b(vit|vellore)\b/i.test(body)) errors.push('omit campus and city names')
  if (/!\[|<Result\b/.test(body)) errors.push('no remote images or chat results')
  if ((body.match(/^ {0,3}<Choice\b/gm)?.length ?? 0) > 1)
    errors.push('at most one optional choice')
  // Catch hard-coded claims even if the invented value appears nowhere in the evidence.
  if (
    /\b\d{1,2}:\d{2}\b|\b(?:room|seat)\s*(?:[a-z]+\s*)?\d+\b/i.test(
      body.replace(/^```sketch[^]*?^```/gm, '').replace(/^<[A-Z].*$/gm, '')
    )
  )
    errors.push('use live facts for times, rooms and seats')
  return errors
}

export function checkLetter(mail: Letter, facts: Facts) {
  const source = mail.subject + '\n' + mail.body
  const errors = checkDraft(source, facts)
  const text = fillFacts(source, facts)
  // A letter is read hours after it is written, so "in 4 days 2 hr" is wrong by then.
  if (/\{\w+_in\}/.test(source)) errors.push('use the date and time, not the time left')
  if (/<[a-z]|(?:```|~~~)sketch|https?:|www\.|\]\(|\b\S+@\S+|\b(?:vit|vellore)\b/i.test(text))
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

export function studyNote(content: string, day: string, known: string[]) {
  const note = content.trim().replace(/\b(yesterday|today|tomorrow)\b/gi, word => {
    const offset = ['yesterday', 'today', 'tomorrow'].indexOf(word.toLowerCase()) - 1
    return new Date(Date.parse(day) + offset * 86400000).toISOString().slice(0, 10)
  })
  if (
    /[@:/]|\d{5}|\b(?:next|last|this|ago|tonight|soon|later|morning|yesterday|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|pin|token|otp|password|login|username|secret|friend|partner|family|health|medication|diagnosis|doctor|therapy|sick|anxiety|depression|mental|medical|money|salary|fees?|loan|payment|account|bank|dating|relationship|roommate)\b/i.test(
      note
    )
  )
    return null
  const words = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
  return known.some(s => words(s) === words(note)) ? null : note
}
