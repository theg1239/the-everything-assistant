import { tool } from 'ai'
import * as z from 'zod'
import { evaluate } from './answers/formula'
import { breakNames, countDays } from './data/academic-calendar'
import { descriptions } from './tool-descriptions'

const dayRange = z.object({ from: z.iso.date(), to: z.iso.date() })

export const sumTools = {
  calculate: tool({
    description: descriptions.calculate.description,
    inputSchema: z.object({
      sums: z
        .array(z.string().trim().min(1).max(256))
        .min(1)
        .max(12)
        .describe(descriptions.calculate.sums),
    }),
    execute: async ({ sums }) => ({
      results: sums.map(sum => {
        const value = evaluate(sum, new Map())
        return { sum, value: value === undefined ? 'not a valid sum' : +value.toPrecision(12) }
      }),
    }),
  }),
  countDays: tool({
    description: descriptions.countDays.description,
    inputSchema: dayRange.extend({
      from: dayRange.shape.from.describe(descriptions.countDays.from),
      to: dayRange.shape.to.describe(descriptions.countDays.to),
      without: z.array(z.enum(breakNames)).optional().describe(descriptions.countDays.without),
      otherDays: z.array(dayRange).max(20).optional().describe(descriptions.countDays.otherDays),
    }),
    execute: async range =>
      range.to < range.from || Date.parse(range.to) - Date.parse(range.from) > 800 * 86_400_000
        ? { error: 'Give a range of at most two years, first day first.' }
        : countDays(range),
  }),
}
