import * as z from 'zod'
import { anyHours } from './plan'

/** What a student chose, small enough to live in a link or on the device. */
export const planSchema = z.object({
  list: z.string(),
  courses: z
    .array(
      z.object({
        code: z.string().max(40),
        /** The list it came from. Missing for a course the student typed in. */
        list: z.string().max(20).optional(),
        title: z.string().max(120).optional(),
        slot: z.string().max(60).optional(),
        faculty: z.array(z.string().max(80)).max(40).default([]),
        slots: z.array(z.string().max(60)).max(60).default([]),
        labs: z.array(z.string().max(60)).max(60).default([]),
      })
    )
    .max(16),
  hours: z
    .object({
      from: z.number().int(),
      until: z.number().int(),
      off: z.array(z.number().int().min(0).max(4)).max(5),
    })
    .default(anyHours),
})
export type SavedPlan = z.infer<typeof planSchema>
export type SavedCourse = SavedPlan['courses'][number]

/** The part after `#`, which browsers keep to themselves. */
export function planHash(plan: SavedPlan) {
  const bytes = new TextEncoder().encode(JSON.stringify(plan))
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

export function readPlanHash(hash: string): SavedPlan | null {
  try {
    const text = atob(hash.replace(/^#/, '').replace(/-/g, '+').replace(/_/g, '/'))
    const bytes = Uint8Array.from(text, c => c.charCodeAt(0))
    return planSchema.parse(JSON.parse(new TextDecoder().decode(bytes)))
  } catch {
    return null
  }
}
