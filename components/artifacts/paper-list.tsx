import { useState } from 'react'
import { ChevronLeft, ChevronRight } from '@/components/icons'
import { Steady } from '@/components/ui/steady'
import { PaperRow } from '../paper-row'
import type { Papers } from './papers'
import { join, type RecordRow } from './records'

export function Syllabi({ items }: { items: RecordRow[] }) {
  return (
    <div className="divide-y divide-border px-[min(1rem,16px)]">
      {items.map((item, i) => (
        <PaperRow key={i} title={item.title} archive={item.detail} link={item.href} />
      ))}
    </div>
  )
}

const select = 'min-h-11 max-w-full bg-card text-sm text-muted-foreground'

export function PaperList({ data }: { data: Papers }) {
  const { items, title, code, total } = data
  const [pickedExam, setExam] = useState<string>()
  const exam = pickedExam ?? data.exam
  const [course, setCourse] = useState('')
  const [pickedYear, setYear] = useState<string>()
  const year = pickedYear ?? data.year
  const [page, setPage] = useState(0)
  const exams = [...new Set(items.flatMap(p => p.exam.split(' + ')).filter(Boolean))].sort()
  const years = [...new Set(items.flatMap(p => p.years))].sort().reverse()
  const matches = items.filter(
    p =>
      (!exam || p.exam.split(' + ').includes(exam)) &&
      (!year || p.years.includes(year)) &&
      (!course || p.code === course)
  )
  const counts = Map.groupBy(items, p => p.code)
  const start = page * 3
  const count = matches.length
  return (
    <div className="rounded-[20px] bg-card">
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-[min(1rem,16px)] pt-4 pb-2">
        <div className="min-w-0">
          <h3 className="text-[1.3125rem] leading-tight font-semibold tracking-tight">{title}</h3>
          <p className="mt-1 flex flex-wrap gap-x-3 text-[.8125rem] text-muted-foreground">
            {code && <span>{code}</span>}
            <span>
              {total && total > items.length ? items.length + ' of ' + total : items.length}{' '}
              {items.length === 1 ? 'paper' : 'papers'}
            </span>
          </p>
        </div>
        <div className="-ml-1 flex max-w-full flex-wrap gap-x-3">
          {counts.size > 1 && (
            <select
              aria-label="paper course"
              value={course}
              onChange={e => {
                setCourse(e.target.value)
                setPage(0)
              }}
              className={select}
            >
              <option value="">all courses</option>
              {Array.from(counts, ([code, papers]) => (
                <option key={code} value={code}>
                  {code} · {papers.length}
                </option>
              ))}
            </select>
          )}
          {years.length > 1 && (
            <select
              aria-label="paper year"
              value={year}
              onChange={e => {
                setYear(e.target.value)
                setPage(0)
              }}
              className={select}
            >
              <option value="">all years</option>
              {years.map(y => (
                <option key={y}>{y}</option>
              ))}
            </select>
          )}
        </div>
      </div>
      {exams.length > 1 && (
        <div role="group" aria-label="exam" className="flex flex-wrap gap-x-4 px-[min(1rem,16px)]">
          {['', ...exams].map(value => (
            <button
              key={value}
              type="button"
              aria-pressed={value === exam}
              onClick={() => {
                setExam(value)
                setPage(0)
              }}
              className="min-h-11 min-w-11 border-b-2 border-transparent px-1 text-[.8125rem] font-medium text-muted-foreground aria-pressed:border-primary aria-pressed:text-primary"
            >
              {value || 'all'}
            </button>
          ))}
        </div>
      )}
      <Steady className="rounded-t-[20px] bg-popover px-[min(1rem,16px)]">
        <div className="divide-y divide-border">
          {matches.slice(start, start + 3).map((p, i) => (
            <PaperRow key={start + i} {...p} archive={join(!code ? p.code : '', p.archive)} />
          ))}
          {!count && (
            <p role="status" className="py-4 text-sm">
              no papers match
            </p>
          )}
        </div>
      </Steady>
      <div className="flex flex-wrap items-center px-[min(1rem,16px)] text-muted-foreground">
        <span className="mr-auto text-[.8125rem]" aria-live="polite">
          {count > 3
            ? `${start + 1}–${Math.min(start + 3, count)} of ${count}`
            : `${count} ${count === 1 ? 'paper' : 'papers'}`}
        </span>
        <button
          type="button"
          className="grid size-11 place-items-center disabled:opacity-30"
          aria-label="previous papers"
          disabled={!page}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft size={16} aria-hidden />
        </button>
        <button
          type="button"
          className="grid size-11 place-items-center disabled:opacity-30"
          aria-label="next papers"
          disabled={start + 3 >= count}
          onClick={() => setPage(page + 1)}
        >
          <ChevronRight size={16} aria-hidden />
        </button>
      </div>
    </div>
  )
}
