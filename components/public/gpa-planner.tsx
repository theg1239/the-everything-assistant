'use client'

import { useState } from 'react'
import { Plus, X } from '@/components/icons'

const points = { S: 10, A: 9, B: 8, C: 7, D: 6, E: 5, F: 0 } as const
type Grade = keyof typeof points
type Course = { id: number; credits: number; grade: Grade }

const start: Course[] = [
  { id: 1, credits: 4, grade: 'A' },
  { id: 2, credits: 3, grade: 'S' },
  { id: 3, credits: 3, grade: 'B' },
  { id: 4, credits: 3, grade: 'A' },
  { id: 5, credits: 1, grade: 'S' },
]

export function gpa(courses: Pick<Course, 'credits' | 'grade'>[]) {
  const credits = courses.reduce((sum, course) => sum + course.credits, 0)
  const earned = courses.reduce((sum, course) => sum + course.credits * points[course.grade], 0)
  return { credits, earned, value: credits ? earned / credits : 0 }
}

const field = 'min-h-11 rounded-xl bg-well text-center tabular-nums shadow-press'

export function GpaPlanner() {
  const [courses, setCourses] = useState(start)
  const [before, setBefore] = useState({ cgpa: '', credits: '' })
  const term = gpa(courses)
  const cgpa = Number(before.cgpa)
  const done = Number(before.credits)
  const known = cgpa > 0 && cgpa <= 10 && done > 0
  const overall = known ? (cgpa * done + term.earned) / (done + term.credits) : undefined
  const wrong = before.cgpa !== '' && !(cgpa >= 0 && cgpa <= 10)
  const change = (id: number, part: Partial<Course>) =>
    setCourses(courses.map(course => (course.id === id ? { ...course, ...part } : course)))
  return (
    <>
      <output className="flex items-end justify-between gap-4">
        <span>
          <span className="block text-[clamp(4.5rem,11vw,7.5rem)] font-light leading-none tracking-[-0.06em] tabular-nums">
            {term.value.toFixed(2)}
          </span>
          <span className="mt-3 block text-muted-foreground">this semester</span>
        </span>
        <span className={known ? 'text-right' : 'invisible'}>
          <span className="block text-4xl font-light tracking-[-0.04em] tabular-nums">
            {(overall ?? 0).toFixed(2)}
          </span>
          <span className="mt-3 block text-muted-foreground">cgpa</span>
        </span>
      </output>
      <ul className="mt-8 grid gap-2">
        {courses.map((course, i) => (
          <li
            key={course.id}
            className="flex flex-wrap items-center justify-between gap-2 max-sm:pb-3 sm:flex-nowrap"
          >
            <select
              aria-label={`credits, course ${i + 1}`}
              value={course.credits}
              onChange={event => change(course.id, { credits: Number(event.target.value) })}
              className={field + ' w-[4.25rem] shrink-0 cursor-pointer border-0 pl-2 text-[.9375rem]'}
            >
              {[1, 1.5, 2, 3, 4, 5].map(n => (
                <option key={n} value={n}>
                  {n} cr
                </option>
              ))}
            </select>
            <div
              role="radiogroup"
              aria-label={`grade, course ${i + 1}`}
              className="grid min-w-0 flex-1 grid-cols-7 rounded-xl bg-well p-1 shadow-press max-sm:order-1 max-sm:basis-full"
            >
              {(Object.keys(points) as Grade[]).map(grade => (
                <button
                  key={grade}
                  type="button"
                  role="radio"
                  aria-checked={grade === course.grade}
                  onClick={() => change(course.id, { grade })}
                  className="min-h-9 rounded-lg max-sm:min-h-11 text-[.9375rem] text-muted-foreground transition-colors duration-150 hover:text-foreground aria-checked:bg-primary aria-checked:font-medium aria-checked:text-primary-foreground"
                >
                  {grade}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label={`remove course ${i + 1}`}
              disabled={courses.length === 1}
              onClick={() => setCourses(courses.filter(({ id }) => id !== course.id))}
              className="-mr-2 grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:text-foreground disabled:opacity-30"
            >
              <X size={15} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        disabled={courses.length > 11}
        onClick={() =>
          setCourses([
            ...courses,
            { id: Math.max(...courses.map(({ id }) => id)) + 1, credits: 3, grade: 'A' },
          ])
        }
        className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-xl pr-3 text-[.9375rem] text-primary disabled:opacity-40"
      >
        <Plus size={16} aria-hidden /> add a course
      </button>
      <div className="mt-5 grid grid-cols-2 gap-3 border-t pt-5">
        {(
          [
            ['cgpa', 'cgpa before', 10],
            ['credits', 'credits done', 300],
          ] as const
        ).map(([key, label, max]) => (
          <label key={key} className="grid gap-2 text-[.9375rem] text-muted-foreground">
            {label}
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={max}
              step="any"
              value={before[key]}
              aria-invalid={(key === 'cgpa' && wrong) || undefined}
              aria-describedby={key === 'cgpa' && wrong ? 'cgpa-range' : undefined}
              onChange={event => setBefore({ ...before, [key]: event.target.value })}
              className={field + ' w-full px-3 text-left text-base text-foreground'}
            />
          </label>
        ))}
        <p id="cgpa-range" role="status" className="col-span-2 min-h-5 text-sm text-warning">
          {wrong && 'cgpa goes from 0 to 10'}
        </p>
      </div>
    </>
  )
}
