import * as z from 'zod'
import type { LanguageRole, ModelConfig } from '@/lib/model-registry'

const day = z.iso.date()
const count = (max: number) => z.number().int().min(0).max(max)
const least = (max: number) => z.number().int().min(1).max(max)

const season = z
  .object({ name: z.string().trim().min(1).max(60), from: day, to: day })
  .refine(({ from, to }) => from <= to, 'the last day is before the first')

const model = z.discriminatedUnion('provider', [
  z.object({
    provider: z.literal('openai'),
    modelId: z.string().trim().min(1).max(80),
    effort: z.enum(['none', 'low', 'medium', 'high']),
  }),
  z.object({
    provider: z.literal('anthropic'),
    modelId: z.string().trim().min(1).max(80),
    effort: z.enum(['low', 'medium', 'high']),
  }),
]) satisfies z.ZodType<ModelConfig>

const roles = [
  'chat',
  'thinkHarder',
  'guestChat',
  'hubWriter',
  'chatTitle',
  'chatAutocomplete',
  'followUps',
  'placementFormatter',
  'hubVtop',
] as const satisfies readonly LanguageRole[]

export const featureNames = [
  'guests',
  'emailSignIn',
  'vtop',
  'thinkHarder',
  'webSearch',
  'uploads',
  'overnight',
  'letters',
  'music',
  'rooms',
] as const
export type Feature = (typeof featureNames)[number]

export const sections = {
  planner: z.object({
    show: z.enum(['season', 'always', 'never']),
    seasons: z.array(season).max(12),
  }),
  features: z.record(z.enum(featureNames), z.boolean()),
  limits: z.object({
    perMinute: least(1000),
    perHour: least(10_000),
    perDay: least(100_000),
    guestEach: least(1000),
    guestNetwork: least(100_000),
    guestTotal: least(1_000_000),
    guestSearches: count(1000),
    guestSearchTotal: count(100_000),
    overnight: count(5000),
    letters: count(1000),
    signInEmails: count(1000),
  }),
  models: z.record(z.enum(roles), model).refine(({ guestChat }) => guestChat.provider === 'openai'),
  notice: z.object({ on: z.boolean(), text: z.string().trim().max(200), until: day.nullable() }),
  paused: z.array(z.string().min(1).max(128)).max(5000),
}

export const modelChoice = z
  .object({ role: z.enum(roles), config: model })
  .refine(({ role, config }) => role !== 'guestChat' || config.provider === 'openai')

export type Settings = { [Name in keyof typeof sections]: z.infer<(typeof sections)[Name]> }
export type Section = keyof Settings
export const isSection = (name: string): name is Section => Object.hasOwn(sections, name)

export function plannerOpen({ show, seasons }: Settings['planner'], today: string) {
  if (show !== 'season') return show === 'always'
  return seasons.some(({ from, to }) => from <= today && today <= to)
}

export function noticeFor({ on, text, until }: Settings['notice'], today: string) {
  return on && text && (!until || today <= until) ? text : null
}
