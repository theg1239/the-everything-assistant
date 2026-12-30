import { readLink } from '@/lib/dream/mail'
import { recordHubOpen } from '@/lib/dream/activity'
import { formButton, layout, lead, linkButton } from '@/lib/email/layout'
import { mergePreferences } from '@/lib/preferences'
import { prisma } from '@/lib/prisma'

function page(request: Request, title: string, rest = '', status = 200) {
  return new Response(
    layout({ title, body: lead(title) + rest, base: new URL(request.url).origin }),
    {
      status,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Referrer-Policy': 'no-referrer',
        'Cache-Control': 'no-store',
      },
    }
  )
}

const broken = (request: Request, status: number) =>
  page(
    request,
    'this link does not work',
    'open the newest email and try again from there.',
    status
  )

/** Mail scanners open every link, so opening one only asks. */
export function GET(request: Request) {
  const link = readLink(new URL(request.url))
  if (!link) return broken(request, 400)
  if (link.action === 'unsubscribe')
    return page(request, 'stop the daily email?', formButton('stop the emails'))
  const useful = link.action === 'up'
  return page(
    request,
    useful ? 'was it useful?' : 'not useful?',
    formButton(useful ? 'yes, it was' : 'no, it was not')
  )
}

export async function POST(request: Request) {
  const link = readLink(new URL(request.url))
  const data = await request.formData().catch(() => null)
  const oneClick = link?.action === 'unsubscribe' && data?.get('List-Unsubscribe') === 'One-Click'
  if (!link || (!oneClick && data?.get('confirm') !== 'yes')) return broken(request, 400)
  const dream = await prisma.dream.findUnique({ where: { id: link.id }, select: { userId: true } })
  if (!dream) return broken(request, 404)
  if (link.action === 'unsubscribe') {
    await mergePreferences(dream.userId, { dailyBriefing: { emailEnabled: false } })
    return page(request, 'the daily email is off', 'you can turn it back on in settings.')
  }
  await recordHubOpen(dream.userId)
  await prisma.dream.update({ where: { id: link.id }, data: { feedback: link.action } })
  return page(
    request,
    'thanks for telling us',
    'the next one will take it into account.' + linkButton('/hub', 'open your hub')
  )
}
