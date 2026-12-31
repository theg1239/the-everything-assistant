import { getAccessStore } from '@/lib/access-store'
import { auth } from '@/lib/auth'
import { readSettings } from '@/lib/settings'
import { taskAction } from '@/lib/vtop-contract'
import { changeTask, getTask } from '@/lib/vtop-task'
import { lifetime } from '@/worker/lifetime'

export async function GET(request: Request) {
  const userId = (await auth())?.user.id
  if (!userId) return new Response(null, { status: 401 })
  const id = new URL(request.url).searchParams.get('id') ?? ''
  const row = await getTask(userId, id)
  return Response.json(row?.state.card ?? null, {
    status: row ? 200 : 404,
    headers: { 'Cache-Control': 'private, no-store' },
  })
}

export async function POST(request: Request) {
  if (
    request.headers.get('origin') !== new URL(request.url).origin ||
    !request.headers.get('content-type')?.startsWith('application/json')
  )
    return new Response(null, { status: 403 })
  const userId = (await auth())?.user.id
  if (!userId) return new Response(null, { status: 401 })
  const parsed = taskAction.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return new Response(null, { status: 400 })
  if ((await readSettings()).paused.includes(userId)) return new Response(null, { status: 403 })
  const presses = getAccessStore()?.getByName(`vtop-task:${userId}`)
  if (presses && !(await presses.consumeWindow({ max: 60, windowSeconds: 600 })))
    return new Response(null, { status: 429 })
  const { taskId, revision, event } = parsed.data
  const stream = new ReadableStream({
    start(controller) {
      const send = (data: unknown) => {
        if (controller.desiredSize !== null)
          controller.enqueue(new TextEncoder().encode(JSON.stringify(data) + '\n'))
      }
      const work = changeTask(
        {
          userId,
          signal: event.action === 'submit' ? undefined : request.signal,
          progress: message => send({ message }),
        },
        taskId,
        revision,
        event
      )
        .then(card => send({ card }))
        .catch(() => send({ error: true }))
        .finally(() => {
          if (controller.desiredSize !== null) controller.close()
        })
      lifetime.getStore()?.waitUntil(work)
    },
  })
  return new Response(stream, {
    headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'private, no-store' },
  })
}
