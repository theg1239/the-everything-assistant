'use server'

import * as z from 'zod'
import { runAction } from '@/lib/action'
import { listModels, modelAnswers } from '@/lib/mgmt/models'
import { chatsOf, findPeople, messagesOf, readPerson } from '@/lib/mgmt/people'
import { prisma } from '@/lib/prisma'
import { changePaused, readSettings, writeSection } from '@/lib/settings'
import { modelChoice, sections } from '@/lib/settings/schema'
import { userRateLimiter } from '@/lib/user-rate-limiter'

const id = z.string().trim().min(1).max(128)
const offset = z.int().min(0).max(100_000)
const admin = <S extends z.ZodType>(schema: S) => ({ role: 'admin' as const, schema, limit: null })

const change = z.discriminatedUnion('section', [
  z.object({ section: z.literal('planner'), value: sections.planner }),
  z.object({ section: z.literal('features'), value: sections.features }),
  z.object({ section: z.literal('limits'), value: sections.limits }),
  z.object({ section: z.literal('notice'), value: sections.notice }),
])
export type SettingsChange = z.input<typeof change>

export async function saveSettings(input: SettingsChange) {
  return runAction(admin(change), input, async (actor, { section, value }) => {
    await writeSection(section, value, actor.id)
    return { ok: true, data: null }
  })
}

export async function saveModel(input: z.input<typeof modelChoice>) {
  return runAction(admin(modelChoice), input, async (actor, { role, config }) => {
    if (!(await modelAnswers(role, config))) return { ok: true, data: { saved: false } }
    const { models } = await readSettings({ fresh: true })
    await writeSection('models', { ...models, [role]: config }, actor.id)
    return { ok: true, data: { saved: true } }
  })
}

export async function readModelList() {
  return runAction(admin(z.undefined()), undefined, async () => ({
    ok: true,
    data: await listModels(),
  }))
}

const search = z.object({ q: z.string().trim().max(120), offset })
export async function searchPeople(input: z.input<typeof search>) {
  return runAction(admin(search), input, async (_, { q, offset }) => ({
    ok: true,
    data: await findPeople(q, offset),
  }))
}

export async function openPerson(input: string) {
  return runAction(admin(id), input, async (_, id) => {
    const data = await readPerson(id)
    return data ? { ok: true, data } : { ok: false, code: 'not_found' }
  })
}

const pause = z.object({ id, paused: z.boolean() })
export async function pausePerson(input: z.input<typeof pause>) {
  return runAction(admin(pause), input, async (actor, { id, paused }) => {
    if (id === actor.id) return { ok: false, code: 'invalid' }
    await changePaused(id, paused, actor.id)
    return { ok: true, data: null }
  })
}

export async function resetUserLimits(input: string) {
  return runAction(admin(id), input, async (_, id) => {
    await (await userRateLimiter()).resetUserLimits(id)
    return { ok: true, data: null }
  })
}

export async function signOutPerson(input: string) {
  return runAction(admin(id), input, async (_, userId) => {
    const { count } = await prisma.session.deleteMany({ where: { userId } })
    return { ok: true, data: { count } }
  })
}

const page = z.object({ id, offset })
export async function readPersonChats(input: z.input<typeof page>) {
  return runAction(admin(page), input, async (_, { id, offset }) => ({
    ok: true,
    data: await chatsOf(id, offset),
  }))
}

export async function readTranscript(input: z.input<typeof page>) {
  return runAction(admin(page), input, async (_, { id, offset }) => ({
    ok: true,
    data: await messagesOf(id, offset),
  }))
}
