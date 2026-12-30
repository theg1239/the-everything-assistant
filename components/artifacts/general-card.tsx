import { ChevronRight } from '@/components/icons'
import type { Records, RecordRow, Table } from './records'

function Row({ row }: { row: RecordRow }) {
  const { title, detail, value, href, email, notes } = row
  return (
    <div className="py-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <div className="min-w-0 flex-auto">
          {href ? (
            <a
              className="flex min-h-11 items-center justify-between gap-2 font-medium text-primary"
              href={href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {title}
              <ChevronRight size={16} className="shrink-0" aria-hidden />
            </a>
          ) : (
            <span className="font-medium">{title}</span>
          )}
          {detail && <p className="text-[.8125rem] text-muted-foreground">{detail}</p>}
        </div>
        {value && <span className="text-sm">{value}</span>}
      </div>
      {email && (
        <a className="flex min-h-11 items-center text-sm text-primary" href={'mailto:' + email}>
          {email}
        </a>
      )}
      {notes?.length ? (
        <details>
          <summary className="min-h-11 cursor-pointer content-center text-sm text-muted-foreground">
            {email ? 'courses' : 'details'}
          </summary>
          {notes.map((note, i) => (
            <p key={i} className="py-1 text-sm">
              {note}
            </p>
          ))}
        </details>
      ) : null}
    </div>
  )
}

function ResultTable({ table }: { table: Table }) {
  return (
    <div
      className="overflow-x-auto py-2"
      role="region"
      aria-label={table.heading || 'results'}
      tabIndex={0}
    >
      <table className="w-full text-left text-sm [&_td]:py-2 [&_th]:py-2 [&_td:not(:last-child)]:pr-4 [&_th:not(:last-child)]:pr-4 [&_th]:font-medium">
        {table.heading && <caption className="text-left font-semibold">{table.heading}</caption>}
        <thead className="text-muted-foreground">
          <tr>
            {table.headers.map((h, i) => (
              <th key={i} scope="col" className="min-w-[5em]">
                {h.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {table.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function GeneralCard({ data: { rows, tables, empty } }: { data: Records }) {
  if (!rows.length && !tables?.length)
    return (
      <p data-empty={empty} className="px-4 py-3 text-sm text-muted-foreground">
        no details available
      </p>
    )
  return (
    <div className="divide-y divide-border px-4">
      {rows.map((row, i) => (
        <Row row={row} key={i} />
      ))}
      {tables?.map((table, i) => (
        <ResultTable table={table} key={i} />
      ))}
    </div>
  )
}
