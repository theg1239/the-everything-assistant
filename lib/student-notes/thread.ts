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

export const threadLink = (id: string) => `https://www.reddit.com/comments/${id.replace('t3_', '')}`

const personal: [RegExp, string][] = [
  [/\bu\/[\w-]+/gi, '[person]'],
  [/https?:\/\/\S+/gi, '[link]'],
  [/[^\s@]+@[^\s@]+\.\w+/g, '[email]'],
  [/\b\d{2}[a-z]{3}\d{4}\b/gi, '[registration number]'],
  [/\+?\d(?:[ -]?\d){9,}/g, '[number]'],
]

export const withoutPersonal = (text: string) =>
  personal
    .reduce((rest, [pattern, label]) => rest.replace(pattern, label), text)
    .replace(/\s+/g, ' ')
    .trim()

export function threadText({ postedAt, title, body, imageText, comments }: Thread) {
  const lines = [
    `Posted ${postedAt.toISOString().slice(0, 7)}: ${withoutPersonal(title)}`,
    withoutPersonal(body),
    imageText && `Text in the picture: ${withoutPersonal(imageText)}`,
    ...comments.map(
      ({ depth, score, body }) =>
        `${depth ? 'Reply to a comment' : 'Comment'}, ${score} votes: ${withoutPersonal(body)}`
    ),
  ]
  return lines.filter(Boolean).join('\n')
}
