import * as z from 'zod'

export const threadSchema = z.object({
  id: z.string().regex(/^t3_[a-z0-9]+$/),
  forum: z.string(),
  postedAt: z.date(),
  title: z.string(),
  body: z.string(),
  imageText: z.string(),
  comments: z.array(
    z.object({ depth: z.number().int(), score: z.number().int(), body: z.string() })
  ),
})
export type Thread = z.infer<typeof threadSchema>

const personal: [RegExp, string][] = [
  [/\bu\/[\w-]+/gi, '[person]'],
  [/(?:https?:\/\/|www\.|\bt\.me\/|\bwa\.me\/)\S+/gi, '[link]'],
  [/(?<!\S)[^\s@]+@[^\s@]+\.\w+/g, '[email]'],
  [/(?<!\S)@[\w.]{3,}/g, '[person]'],
  [/\b\d{2}[a-z]{3}\d{4}\b/gi, '[registration number]'],
  [/(?<!\d)(?:\+?91[ .-]?)?\(?[6-9](?:[ ().-]{0,2}\d){9}(?!\d)/g, '[number]'],
]

export const withoutPersonal = (text: string) =>
  personal
    .reduce((rest, [pattern, label]) => rest.replace(pattern, label), text)
    .replace(/\s+/g, ' ')
    .trim()

export function threadText({ forum, postedAt, title, body, imageText, comments }: Thread) {
  const lines = [
    `Forum ${forum}, posted ${postedAt.toISOString().slice(0, 7)}: ${withoutPersonal(title)}`,
    withoutPersonal(body),
    imageText && `Text in the picture: ${withoutPersonal(imageText)}`,
    ...comments.map(
      ({ depth, score, body }) =>
        `${'  '.repeat(depth)}${depth ? 'Reply' : 'Comment'}, ${score} votes: ${withoutPersonal(body)}`
    ),
  ]
  return lines.filter(Boolean).join('\n')
}
