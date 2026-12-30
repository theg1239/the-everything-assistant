import type { Runtime } from '../answer-parts'
import type { Attributes } from '@/lib/answers/registry'
import { evaluate, figure } from '@/lib/answers/formula'

export default function Chart({
  data,
  inputs,
  panel,
}: Runtime & { data: Attributes<'Chart'>; panel: string }) {
  const rows = data.rows.map(
    ([label, v]) => [label, typeof v === 'string' ? evaluate(v, inputs) : v] as const
  )
  const scale = Math.max(1, ...rows.map(([, n]) => Math.abs(n ?? 0)))
  return (
    <ul className={panel}>
      {rows.map(([label, value], i) => (
        <li className="py-2 text-sm tabular-nums" key={i}>
          <div className="flex justify-between gap-2">
            <span>{label}</span>
            {figure(value, data.unit)}
          </div>
          <div
            className="mt-2 h-2 rounded-full bg-primary"
            style={{ width: `${(100 * Math.abs(value ?? 0)) / scale}%` }}
          />
        </li>
      ))}
    </ul>
  )
}
