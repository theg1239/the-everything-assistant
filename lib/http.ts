import type * as z from 'zod'
import { apiMessageSchema, type ApiMessage } from '@/types/api/common'

class UnexpectedResponseError extends Error {
  readonly url: string

  constructor(url: string, issues: z.ZodError) {
    super('Unexpected response from the server', { cause: issues })
    this.name = 'UnexpectedResponseError'
    this.url = url
  }
}

export function fromOurPage(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site')
  return (
    (!site || site === 'same-origin') &&
    request.headers.get('origin') === new URL(request.url).origin
  )
}

export async function readJson<S extends z.ZodType>(
  response: Response,
  schema: S
): Promise<z.infer<S>> {
  const body: unknown = await response.json()
  const parsed = schema.safeParse(body)
  if (!parsed.success) throw new UnexpectedResponseError(response.url, parsed.error)
  return parsed.data
}

export async function readApiMessage(response: Response): Promise<ApiMessage> {
  const body: unknown = await response.json().catch(() => null)
  return apiMessageSchema.parse(body)
}
