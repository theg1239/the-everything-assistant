import { Fragment, useState } from 'react'
import { FileLink } from '@/components/file-link'
import type { Records, RecordRow, Table } from './records'

function Row({ row }: { row: RecordRow }) {
  const { title, detail, value, stacked, href, email, notes } = row
  return (
    <div className="py-2.5">
      <div
        className={'flex items-baseline justify-between gap-x-4 ' + (stacked ? 'flex-wrap' : '')}
      >
        <div className="min-w-0 flex-1">
          {href ? (
            <FileLink
              className="-my-1.5 flex min-h-10 items-center justify-between gap-2 font-medium text-primary"
              href={href}
              title={title}
            >
              {title}
            </FileLink>
          ) : (
            <span className="font-medium">{title}</span>
          )}
          {detail && <p className="text-[.8125rem] text-muted-foreground">{detail}</p>}
        </div>
        {value && (
          <span
            className={stacked ? 'basis-full text-sm' : 'max-w-[45%] shrink-0 text-right text-sm'}
          >
            {value}
          </span>
        )}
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

function Rows({ rows }: { rows: Records['rows'] }) {
  return rows.map((row, i) => (
    <Fragment key={i}>
      {row.group && row.group !== rows[i - 1]?.group && (
        <h4 className="pb-2 pt-4 text-sm text-muted-foreground">{row.group}</h4>
      )}
      <Row row={row} />
    </Fragment>
  ))
}

const firstRows = 8

export function ResultTable({ table }: { table: Table }) {
  const [all, setAll] = useState(table.rows.length <= firstRows + 4)
  return (
    <>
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
          <tbody className="divide-y divide-foreground/[.08]">
            {(all ? table.rows : table.rows.slice(0, firstRows)).map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!all && (
        <button
          type="button"
          className="min-h-12 w-full text-left text-sm text-primary"
          onClick={() => setAll(true)}
        >
          show all {table.rows.length}
        </button>
      )}
    </>
  )
}

function LongList({ rows }: { rows: Records['rows'] }) {
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(6)
  const wanted = query.toLowerCase().split(/\s+/).filter(Boolean)
  const matches = rows.filter(({ title, detail, value, group }) => {
    const text = [title, detail, value, group].join(' ').toLowerCase()
    return wanted.every(word => text.includes(word))
  })
  const left = matches.length - shown
  return (
    <div className="divide-y divide-foreground/[.08] px-4">
      <input
        type="search"
        aria-label="search this list"
        placeholder={'search all ' + rows.length}
        className="min-h-12 w-full bg-transparent text-base placeholder:text-muted-foreground focus:outline-none"
        value={query}
        onChange={event => setQuery(event.target.value)}
      />
      <Rows rows={matches.slice(0, shown)} />
      {!matches.length && (
        <p role="status" className="py-3 text-sm text-muted-foreground">
          no matches
        </p>
      )}
      {left > 0 && (
        <button
          type="button"
          className="min-h-12 w-full text-left text-sm text-primary"
          onClick={() => setShown(shown + 24)}
        >
          {left > 24 ? 'show 24 more of ' + left : 'show ' + left + ' more'}
        </button>
      )}
    </div>
  )
}

export function GeneralCard({ data: { rows, tables, empty, long } }: { data: Records }) {
  if (long && rows.length > 10) return <LongList rows={rows} />
  if (!rows.length && !tables?.length)
    return (
      <p data-empty={empty} className="px-4 py-3 text-sm text-muted-foreground">
        no details available
      </p>
    )
  return (
    <div className="divide-y divide-foreground/[.08] px-4">
      <Rows rows={rows} />
      {tables?.map((table, i) => (
        <ResultTable table={table} key={i} />
      ))}
    </div>
  )
}
