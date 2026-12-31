import { createElement, type ComponentType } from 'react'
import * as views from '../../components/answer-parts'
import { z } from 'zod'
import { evaluate, figure } from './formula'

const text = z.string().trim().min(1).max(500)
const label = text.max(120)
const name = label.regex(/^[a-zA-Z][a-zA-Z0-9_]{0,31}$/).refine(key => key !== 'constructor')
const number = z.number().min(-1e12).max(1e12)
const input = { name, label, value: number.default(0) }
const options = z.array(label).min(2).max(8)
const pairs = z.strictObject({
  items: z
    .array(z.tuple([label, text]))
    .min(1)
    .max(24),
})
const question = z
  .tuple([text, z.array(text).min(2).max(8), z.int().nonnegative(), text])
  .refine(([, choices, answer]) => answer < choices.length)
const questions = z
  .array(question.nullable().catch(null))
  .transform(items => items.filter(item => item !== null).slice(0, 24))
  .pipe(z.array(question).min(1))

const schemas = {
  Slider: z
    .strictObject({
      ...input,
      min: number.default(0),
      max: number.default(100),
      step: number.positive().default(1),
    })
    .refine(p => p.min < p.max && p.min <= p.value && p.value <= p.max),
  NumberField: z.strictObject(input),
  Choice: z
    .strictObject({ ...input, options })
    .refine(p => Number.isInteger(p.value) && !!p.options[p.value]),
  Value: z
    .strictObject({
      label,
      value: z.union([text, number]).optional(),
      formula: text.optional(),
      unit: label.optional(),
      warn: label.regex(/^(?:<=?|>=?|==|!=)\s*-?\d+(?:\.\d+)?$/).optional(),
    })
    .refine(p => (p.value === undefined) !== (p.formula === undefined)),
  Columns: z.strictObject({}),
  Chart: z.strictObject({
    rows: z
      .array(z.tuple([label, z.union([number, text])]))
      .min(1)
      .max(24),
    unit: label.optional(),
  }),
  Checklist: z.strictObject({ items: z.array(text).min(1).max(24) }),
  Steps: pairs,
  Schedule: pairs,
  Quiz: z.strictObject({ items: questions }),
  Ask: z.strictObject({ text: label.regex(/^[^\p{Cc}\p{Cf}]+$/u) }),
  StillTrue: z.strictObject({ claim: text.max(200) }),
  Result: z.strictObject({ tool: z.enum(['queryVTOP', 'findPastPapers', 'getMessMenu']) }),
}

function part<T extends object>(
  View: ComponentType<views.Runtime & { data: NoInfer<T> }>,
  schema: z.ZodType<T>,
  description: string,
  plain: (data: NoInfer<T>, inputs: ReadonlyMap<string, number>, showQuizAnswers: boolean) => string
) {
  function parse(raw: unknown) {
    const parsed = schema.safeParse(raw)
    if (!parsed.success) return
    const data = parsed.data
    return {
      data,
      render: (runtime: views.Runtime) => createElement(View, { ...runtime, data }),
      plain: (inputs: ReadonlyMap<string, number>, showQuizAnswers = true) =>
        plain(data, inputs, showQuizAnswers),
    }
  }
  return { schema, description, parse }
}

const inputText = ({ label, value }: { label: string; value: number }) => `${label}: ${value}`
const rowsText = ({ items }: z.infer<typeof pairs>) => items.map(row => row.join(': ')).join('\n')

export const registry = {
  Slider: part(
    views.Field,
    schemas.Slider,
    'name="x" label="missed" min={0} max={6} value={1} />',
    inputText
  ),
  NumberField: part(
    views.Field,
    schemas.NumberField,
    'name="n" label="total" value={37} />',
    inputText
  ),
  Choice: part(
    views.Choice,
    schemas.Choice,
    'name="x" label="plan" options={["A","B"]} /> (index from 0)',
    p => `${p.label}: ${p.options.join(' / ')} (selected ${p.options[p.value]})`
  ),
  Value: part(
    views.Value,
    schemas.Value,
    'label="attendance" formula="29/(37+x)*100" unit="%" warn="< 75" /> or value instead of formula',
    (p, inputs) => `${p.label}: ${figure(p.value ?? evaluate(p.formula!, inputs), p.unit)}`
  ),
  Columns: part(views.Columns, schemas.Columns, '>2 or 3 parts</Columns>', () => ''),
  Chart: part(
    views.Chart,
    schemas.Chart,
    'rows={[["A",3],["B","x/40*100"]]} unit="%" /> numbers or formulas',
    (p, inputs) =>
      p.rows
        .map(
          ([name, v]) =>
            `${name}: ${figure(typeof v === 'string' ? evaluate(v, inputs) : v, p.unit)}`
        )
        .join('\n')
  ),
  Checklist: part(views.Checklist, schemas.Checklist, 'items={["task"]} />', p =>
    p.items.map(s => `[ ] ${s}`).join('\n')
  ),
  Steps: part(
    views.Steps,
    schemas.Steps,
    'items={[["step","detail"]]} /> (the card adds numbers)',
    rowsText
  ),
  Schedule: part(views.Schedule, schemas.Schedule, 'items={[["time","task"]]} />', rowsText),
  Quiz: part(
    views.Quiz,
    schemas.Quiz,
    'items={[["question",["A","B"],0,"reason"]]} /> (correct index from 0, the card adds question numbers and letters)',
    (p, _, showQuizAnswers) =>
      p.items
        .map(([q, choices, i, why]) =>
          [q, choices.join(' / '), ...(showQuizAnswers ? [`${choices[i]}: ${why}`] : [])].join('\n')
        )
        .join('\n')
  ),
  Ask: part(views.Ask, schemas.Ask, '>one answer they can tap</Ask>', () => ''),
  StillTrue: part(views.StillTrue, schemas.StillTrue, 'claim="one short sentence" />', () => ''),
  Result: part(
    views.Result,
    schemas.Result,
    'tool="findPastPapers" /> places this turn’s card once (also getMessMenu)',
    p =>
      ({ queryVTOP: 'academic records', findPastPapers: 'past papers', getMessMenu: 'menu' })[
        p.tool
      ]
  ),
}

export type Tag = keyof typeof schemas
export type Attributes<K extends Tag> = z.infer<(typeof schemas)[K]>
