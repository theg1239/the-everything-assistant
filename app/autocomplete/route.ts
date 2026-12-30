import * as z from 'zod'
import { getAutocompleteSuggestion } from '@/app/actions/autocomplete'

const autocompleteInput = z.object({
  partial: z.string().max(1000),
  recentMessages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(240),
      })
    )
    .max(6),
})

export async function POST(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin') return new Response(null, { status: 403 })
  if (request.headers.get('content-type') !== 'application/json') {
    return new Response(null, { status: 415 })
  }

  const input = autocompleteInput.safeParse(await request.json().catch(() => null))
  if (!input.success) return new Response(null, { status: 400 })

  const suggestion = await getAutocompleteSuggestion(input.data, request.signal)
  if (suggestion === null) return new Response(null, { status: 401 })
  return new Response(suggestion, { headers: { 'Cache-Control': 'private, no-store' } })
}
