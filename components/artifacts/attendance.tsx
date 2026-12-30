'use client'

import { useState } from 'react'
import { ChevronDown } from '@/components/icons'
import type { Course } from './academic'

function SessionDetails({ attended, total }: NonNullable<Course['counts']>) {
  return (
    <>
      {total <= 200 && (
        <div
          aria-hidden
          className="my-2 flex h-[1.625rem]"
          style={{ gap: `min(2px, ${55 / total}%)` }}
        >
          {Array.from({ length: total }, (_, i) => (
            <span
              key={i}
              className={
                i < attended ? 'flex-1 rounded-[2px] bg-primary' : 'flex-1 rounded-[2px] bg-edge'
              }
            />
          ))}
        </div>
      )}
      <table className="w-full table-fixed text-right text-[.8125rem] [&_th]:font-medium [&_th]:py-2 [&_td]:py-2">
        <thead className="text-muted-foreground [@container(max-width:16rem)]:sr-only">
          <tr>
            <th className="text-left">if you</th>
            <th>attendance</th>
            <th>vs. 75%</th>
          </tr>
        </thead>
        <tbody>
          {[1, 2].map(missed => {
            const projected = (100 * attended) / (total + missed)
            const delta = projected - 75
            return (
              <tr
                key={missed}
                className="border-t border-border [@container(max-width:16rem)]:flex [@container(max-width:16rem)]:flex-col [@container(max-width:16rem)]:items-start"
              >
                <th scope="row" className="text-left">
                  miss {missed === 1 ? 'one' : 'two'}
                </th>
                <td className={delta < 0 ? 'text-warning' : ''}>{projected.toFixed(1)}%</td>
                <td className={delta < 0 ? 'text-warning' : ''}>
                  {delta > 0 ? '+' : ''}
                  {delta.toFixed(1)} pts
                  <span className="hidden [@container(max-width:16rem)]:inline"> vs. 75%</span>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

export function Attendance({ courses }: { courses: Course[] }) {
  // Rows open on their own. Closing another one would move the row being pressed.
  const [open, setOpen] = useState([0])
  return (
    <div className="[container-type:inline-size] divide-y divide-border px-[min(1rem,5%)]">
      {courses.map(({ title, code, rate, counts }, index) => {
        const active = open.includes(index)
        const warning = rate < 77 ? 'text-warning' : ''
        return (
          <div key={index}>
            <button
              type="button"
              aria-expanded={active}
              className="flex min-h-11 w-full flex-wrap items-center gap-x-2 py-2.5 text-left"
              onClick={() => setOpen(active ? open.filter(i => i !== index) : [...open, index])}
            >
              <span className="min-w-0 flex-1 basis-28 font-semibold">
                {title}
                {code && code !== title && (
                  <span className="block text-[.8125rem] font-normal text-muted-foreground">
                    {code}
                  </span>
                )}
              </span>
              {!active && (
                <span className={'text-xl font-semibold ' + warning}>{rate.toFixed(1)}%</span>
              )}
              <ChevronDown size={16} className={active ? 'rotate-180' : ''} aria-hidden />
            </button>
            {active && (
              <div className="pb-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                  <strong
                    className={
                      'text-[length:min(3.375rem,29cqw)] leading-none font-semibold tracking-[-.05em] ' +
                      warning
                    }
                  >
                    {rate.toFixed(1)}
                    <span className="text-[.65em]">%</span>
                  </strong>
                  {counts && (
                    <span className="text-[.8125rem] text-muted-foreground">
                      {counts.attended} of {counts.total} attended
                    </span>
                  )}
                </div>
                {counts && <SessionDetails {...counts} />}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
