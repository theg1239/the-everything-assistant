import type { LanguageModel } from 'ai'
import { prisma } from '../prisma'
import { getAccessStore } from '@/lib/access-store'
import { sendEmail, type EmailBinding } from '../email/send'
import { readCampus } from '../campus/store'
import { refreshLectures } from '@/lib/campus/lectures'
import { syncCampus } from '../campus/sync'
import { campusFacts } from '../campus/facts'
import { dayMs } from '../campus/time'
import type { CampusState } from '../campus/types'
import { writeDream, type Reader } from './agent'
import { atTime, context, indiaDay, reader } from './context'
import { checkLetter, letter } from './check'
import { renderMail } from './mail'
import { renameTicks } from './marks'
import { latest, savedMarks } from './pages'
import { eligible, instanceId, reserve, type Night } from './schedule'

export type Steps = {
  do<T extends boolean>(
    name: string,
    options: { retries: { limit: number; delay: string }; timeout: string },
    fn: () => Promise<T>
  ): Promise<T>
  sleepUntil(name: string, time: Date): Promise<void>
}

export const production = {
  now: () => new Date(),
  sync: syncCampus,
  lectures: refreshLectures,
  read: readCampus,
  facts: campusFacts,
  access: getAccessStore,
}

type Services = typeof production & { model?: LanguageModel; mail?: EmailBinding; lookup?: Reader }

const readLately = ({ sync }: CampusState, now: Date) =>
  Object.values(sync.parts).some(
    ({ syncedAt }) => syncedAt && +now - Date.parse(syncedAt) < 3 * dayMs
  )

async function write(night: Night, services: Services, fresh: boolean) {
  const { userId, day, time } = night
  const id = instanceId(night)
  const prior = await prisma.dream.findUnique({ where: { id } })
  if (prior?.status !== 'running') return prior?.status === 'ready'
  const user = await eligible(prisma, night, services.now())
  if (!user || indiaDay(services.now()) !== day) return false
  const state = await services.read(userId)
  if (!state.linked || state.sync.state !== 'idle') return false
  if (!fresh && !readLately(state, services.now())) return false
  const morning = atTime(day, time)
  const evidence = await context(userId, state, morning, user.wish, services.facts(state, morning))
  const result = await writeDream(evidence, services.lookup ?? reader(userId, day), {
    model: services.model,
  })
  if (!result.ok) return false
  return prisma.$transaction(async tx => {
    const current = await eligible(tx, night, services.now())
    if (
      !current ||
      current.wish !== user.wish ||
      (evidence.personal && current.memory?.isEnabled === false)
    )
      return false
    const ready = !!(current.email && result.email)
    const claim = await tx.dream.updateMany({
      where: { id, userId, status: 'running' },
      data: {
        status: ready ? 'ready' : 'silent',
        usage: result.usage,
        ...(ready && result.email && { email: result.email }),
      },
    })
    if (!claim.count) return false
    for (const { renamed, ...draft } of result.pages) {
      const original = state.pages.find(p => p.key === draft.key)
      const page = await latest(tx, userId, draft.key)
      if (page?.id !== original?.id) throw new Error('page changed')
      if (page?.body === draft.body && page.title === draft.title) continue
      await tx.hubPage.create({
        data: {
          ...draft,
          userId,
          dreamId: id,
          writtenBy: 'dream',
          ...(draft.key !== 'today' &&
            page?.marks && { marks: renameTicks(savedMarks.parse(page.marks), renamed) }),
        },
      })
    }
    if (evidence.personal?.autoSave && current.memory?.autoSave !== false) {
      for (const content of result.additions) {
        const known = await tx.memory.findFirst({
          where: { userId, retiredAt: null, content: { equals: content, mode: 'insensitive' } },
        })
        if (!known) await tx.memory.create({ data: { userId, content, dreamId: id } })
      }
      for (const memoryId of result.retirements) {
        const original = evidence.personal.memories.find(m => m.id === memoryId)
        if (original)
          await tx.memory.updateMany({
            where: { userId, id: memoryId, retiredAt: null, content: original.content },
            data: { retiredBy: id, retiredAt: services.now() },
          })
      }
    }
    return ready
  })
}

async function deliver(night: Night, services: Services) {
  const id = instanceId(night)
  const { userId, day, time } = night
  const now = services.now()
  if (indiaDay(now) !== day || now < atTime(day, time)) return false
  const dream = await prisma.dream.findUnique({ where: { id, userId } })
  if (dream?.status !== 'ready') return false
  const email = letter.safeParse(dream.email).data
  const store = services.access()
  if (!email || !store || !(await eligible(prisma, night, now))?.email) return false
  const state = await services.read(userId)
  if (!state.linked || state.sync.state !== 'idle') return false
  const facts = new Map(services.facts(state, now).map(f => [f.name, f]))
  const { errors, text } = checkLetter(email, facts)
  if (errors.length) return false
  const [subject, ...body] = text.split('\n')
  const mail = renderMail({ subject: subject!, body: body.join('\n') }, id)
  const recipient = await prisma.$transaction(async tx => {
    const user = await eligible(tx, night, services.now())
    if (!user?.email) return null
    const claimed = await tx.dream.updateMany({
      where: { id, userId, status: 'ready', sentAt: null },
      data: { status: 'claimed' },
    })
    return claimed.count ? user.email : null
  })
  if (!recipient) return false
  const outcome = await sendEmail(store, 'briefing', recipient, subject!, mail, services.mail)
  await prisma.dream.update({
    where: { id, userId },
    data:
      outcome === 'sent'
        ? { status: 'sent', sentAt: services.now() }
        : { status: outcome === 'uncertain' ? 'uncertain' : 'unsent' },
  })
  return outcome === 'sent'
}

export async function runNight(night: Night, step: Steps, services: Services = production) {
  const { userId, day, time } = night
  const id = instanceId(night)
  const durable = { retries: { limit: 3, delay: '5 seconds' }, timeout: '2 minutes' }
  if (time < '01:45') await step.sleepUntil('india midnight', atTime(day, '00:00'))
  if (!(await step.do('reserve', durable, () => reserve(night, services.now())))) return
  const refresh = async () => {
    if (!(await eligible(prisma, night, services.now()))) return false
    return (await services.sync(userId)) === 'ok'
  }
  let synced = await step.do('refresh', durable, refresh)
  if (!synced && time >= '01:45') {
    await step.sleepUntil('second try', new Date(+atTime(day, time) - 45 * 60000))
    synced = await step.do('refresh again', durable, refresh)
  }
  if (synced)
    await step.do('lecture topics', { ...durable, timeout: '3 minutes' }, async () => {
      if (!(await eligible(prisma, night, services.now()))) return false
      return services.lectures(userId).then(
        () => true,
        () => false
      )
    })
  const ready = await step.do('write and publish', { ...durable, timeout: '5 minutes' }, () =>
    write(night, services, synced)
  )
  if (!ready) {
    await step.do('close', durable, async () => {
      await prisma.dream.updateMany({
        where: { id, status: 'running' },
        data: { status: 'failed' },
      })
      return true
    })
    return
  }
  await step.sleepUntil('chosen time', atTime(day, time))
  await step.do('deliver', durable, () => deliver(night, services))
}
