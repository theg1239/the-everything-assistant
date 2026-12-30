import { readLink } from '@/lib/dream/mail'
import { recordHubOpen } from '@/lib/dream/activity'
import { mergePreferences } from '@/lib/preferences'
import { prisma } from '@/lib/prisma'

const headers = {
  'Content-Type': 'text/html; charset=utf-8',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
}

export function GET(request: Request) {
  const link = readLink(new URL(request.url))
  if (!link) return new Response('invalid link', { status: 400 })
  const label =
    link.action === 'unsubscribe'
      ? 'stop daily emails'
      : link.action === 'up'
        ? 'mark as helpful'
        : 'mark as not helpful'
  return new Response(
    `<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${label}</title><form method="post"><button name="confirm" value="yes">${label}</button></form></html>`,
    { headers }
  )
}

export async function POST(request: Request) {
  const link = readLink(new URL(request.url))
  const data = await request.formData().catch(() => null)
  const oneClick = link?.action === 'unsubscribe' && data?.get('List-Unsubscribe') === 'One-Click'
  if (!link || (!oneClick && data?.get('confirm') !== 'yes'))
    return new Response('invalid request', { status: 400 })
  const dream = await prisma.dream.findUnique({ where: { id: link.id }, select: { userId: true } })
  if (!dream) return new Response('unknown email', { status: 404 })
  if (link.action === 'unsubscribe') {
    await mergePreferences(dream.userId, { dailyBriefing: { emailEnabled: false } })
    return new Response('daily emails are off', { headers })
  }
  await recordHubOpen(dream.userId)
  await prisma.dream.update({ where: { id: link.id }, data: { feedback: link.action } })
  return new Response('thanks for letting us know', { headers })
}
