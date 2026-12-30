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
  .tuple([text, options, z.int().nonnegative(), text])
  .refine(([, choices, answer]) => answer < choices.length)

function part<T extends object>(
  schema: z.ZodType<T>,
  description: string,
  plain: (data: NoInfer<T>, inputs: ReadonlyMap<string, number>) => string
) {
  function parse(raw: unknown) {
    const parsed = schema.safeParse(raw)
    if (!parsed.success) return
    const data = parsed.data
    return { data, plain: (inputs: ReadonlyMap<string, number>) => plain(data, inputs) }
  }
  return { schema, description, parse }
}

const inputText = ({ label, value }: { label: string; value: number }) => `${label}: ${value}`
const rowsText = ({ items }: z.infer<typeof pairs>) => items.map(row => row.join(': ')).join('\n')

export const registry = {
  Slider: part(
    z
      .strictObject({
        ...input,
        min: number.default(0),
        max: number.default(100),
        step: number.positive().default(1),
      })
      .refine(p => p.min < p.max && p.min <= p.value && p.value <= p.max),
    'name="x" label="missed" min={0} max={6} value={1} />',
    inputText
  ),
  NumberField: part(z.strictObject(input), 'name="n" label="total" value={37} />', inputText),
  Choice: part(
    z
      .strictObject({ ...input, options })
      .refine(p => Number.isInteger(p.value) && !!p.options[p.value]),
    'name="x" label="plan" options={["A","B"]} /> (index from 0)',
    p => `${p.label}: ${p.options.join(' / ')} (selected ${p.options[p.value]})`
  ),
  Value: part(
    z
      .strictObject({
        label,
        value: z.union([text, number]).optional(),
        formula: text.optional(),
        unit: label.optional(),
        warn: label.regex(/^(?:<=?|>=?|==|!=)\s*-?\d+(?:\.\d+)?$/).optional(),
      })
      .refine(p => (p.value === undefined) !== (p.formula === undefined)),
    'label="attendance" formula="29/(37+x)*100" unit="%" warn="< 75" /> or value instead of formula',
    (p, inputs) => `${p.label}: ${figure(p.value ?? evaluate(p.formula!, inputs), p.unit)}`
  ),
  Columns: part(z.strictObject({}), '>2 or 3 parts</Columns>', () => ''),
  Chart: part(
    z.strictObject({
      rows: z
        .array(z.tuple([label, number]))
        .min(1)
        .max(24),
    }),
    'rows={[["A",3],["B",5]]} />',
    p => p.rows.map(row => row.join(': ')).join('\n')
  ),
  Checklist: part(
    z.strictObject({ items: z.array(text).min(1).max(24) }),
    'items={["task"]} />',
    p => p.items.map(s => `[ ] ${s}`).join('\n')
  ),
  Steps: part(pairs, 'items={[["step","detail"]]} />', rowsText),
  Schedule: part(pairs, 'items={[["time","task"]]} />', rowsText),
  Quiz: part(
    z.strictObject({ items: z.array(question).min(1).max(12) }),
    'items={[["question",["A","B"],0,"reason"]]} /> (correct index from 0)',
    p =>
      p.items
        .map(([q, choices, i, why]) => `${q}\n${choices.join(' / ')}\n${choices[i]}: ${why}`)
        .join('\n')
  ),
  Ask: part(z.strictObject({ text: label }), '>short follow-up</Ask>', p => p.text),
  Result: part(
    z.strictObject({ tool: z.enum(['queryVTOP', 'findPastPapers', 'getMessMenu']) }),
    'tool="findPastPapers" /> places this turn’s card once (also queryVTOP, getMessMenu)',
    p =>
      ({ queryVTOP: 'academic records', findPastPapers: 'past papers', getMessMenu: 'menu' })[
        p.tool
      ]
  ),
}

export type Tag = keyof typeof registry
export type Attributes<K extends Tag> = z.infer<(typeof registry)[K]['schema']>
