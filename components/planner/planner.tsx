'use client'

import './planner.css'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { toast } from 'sonner'
import { Choice } from '@/components/hub/choice'
import { ChevronLeft, ChevronRight, Copy, Share, X } from '@/components/icons'
import { Page, PageBar } from '@/components/space'
import {
  planHash,
  planSchema,
  readPlanHash,
  type SavedCourse,
  type SavedPlan,
} from '@/lib/planner/link'
import { courseLists, listedSemester, readOffered, type Offered } from '@/lib/planner/offered'
import {
  anyHours,
  openSlots,
  planWeeks,
  type Hours,
  type Pick,
  type Placed,
} from '@/lib/planner/plan'
import type { Meeting } from '@/lib/planner/slots'
import { AddCourse } from './add-course'
import { CourseChoices } from './course-choices'
import { WeekGrid } from './week-grid'

const storeKey = 'course-planner'
const nothing: SavedPlan = { list: 'scope-25', courses: [], hours: anyHours }
const schools = [...new Set(courseLists.map(list => list.school))]
const hour = (time: number) => `${Math.floor(time / 60) % 12 || 12} ${time < 720 ? 'am' : 'pm'}`
const hoursFrom = [8, 9, 10, 11, 12, 14].map(h => h * 60)
const hoursUntil = [13, 14, 16, 17, 18, 19, 20].map(h => h * 60)

function savedPlan(): SavedPlan {
  try {
    return planSchema.parse(JSON.parse(localStorage.getItem(storeKey) ?? ''))
  } catch {
    return nothing
  }
}

async function loadList(id: string): Promise<Offered[]> {
  const response = await fetch(`/ffcs/${id}.json`)
  if (!response.ok) throw new Error('could not load the course list')
  return readOffered(await response.json())
}

function pickOf(course: SavedCourse, lists: Map<string, Offered[]>): Pick | null {
  const { code, faculty, slots, labs } = course
  if (course.slot)
    return {
      code,
      title: course.title || code,
      sections: [{ faculty: '', slot: course.slot, room: '' }],
      faculty,
      slots,
      labs,
    }
  const found = lists.get(course.list ?? '')?.find(offered => offered.code === code)
  return found ? { ...found, faculty, slots, labs } : null
}

const slotLabel = ({ sections: [section] }: Placed) =>
  [section?.slot, section?.lab?.slot].filter(Boolean).join(', ') || 'no fixed time'

function asText(courses: Placed[], titles: Map<string, string>) {
  return courses
    .map(course => {
      const { faculty, room } = course.sections[0]!
      return [titles.get(course.code), slotLabel(course), faculty, room].filter(Boolean).join(' · ')
    })
    .join('\n')
}

export function Planner() {
  const { data: session } = useSession()
  const [plan, setPlan] = useState<SavedPlan>()
  /** A plan someone sent. It stays apart from the student's own until they take it. */
  const [visiting, setVisiting] = useState(false)
  const [at, setAt] = useState(0)
  const [active, setActive] = useState<string>()
  const [preview, setPreview] = useState<Meeting[]>([])
  const [side, setSide] = useState<'courses' | 'week'>('courses')

  useEffect(() => {
    const open = () => {
      const sent = window.location.hash ? readPlanHash(window.location.hash) : null
      setVisiting(sent !== null)
      setPlan(sent ?? savedPlan())
      setSide(sent ? 'week' : 'courses')
      setAt(0)
    }
    open()
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])

  const current = plan ?? nothing
  function change(next: SavedPlan) {
    setPlan(next)
    setAt(0)
    setPreview([])
    if (visiting) return
    try {
      localStorage.setItem(storeKey, JSON.stringify(next))
    } catch {
      // Private windows may refuse storage. The plan still works until the tab closes.
    }
  }
  const changeCourse = (code: string, part: Partial<SavedCourse>) =>
    change({
      ...current,
      courses: current.courses.map(course =>
        course.code === code ? { ...course, ...part } : course
      ),
    })

  const listIds = [
    ...new Set([current.list, ...current.courses.flatMap(course => course.list ?? [])]),
  ].filter(id => courseLists.some(list => list.id === id))
  const loaded = useQueries({
    queries: listIds.map(id => ({
      queryKey: ['course list', id],
      queryFn: () => loadList(id),
      staleTime: Infinity,
      enabled: plan !== undefined,
    })),
    combine: results => ({
      failed: results.some(result => result.isError),
      ready: results.every(result => result.isSuccess),
      retry: () => results.forEach(result => result.isError && void result.refetch()),
      lists: new Map(listIds.flatMap((id, i) => (results[i]?.data ? [[id, results[i].data]] : []))),
    }),
  })
  const picks = useMemo(
    () => current.courses.flatMap(course => pickOf(course, loaded.lists) ?? []),
    [current.courses, loaded.lists]
  )
  const wanted = useDeferredValue(picks)
  const hours: Hours = current.hours
  const { weeks, more, problem } = useMemo(() => planWeeks(wanted, hours), [wanted, hours])
  const open = useMemo(
    () => (active ? openSlots(wanted, hours, active) : new Set<string>()),
    [wanted, hours, active]
  )
  const titles = useMemo(() => new Map(picks.map(pick => [pick.code, pick.title])), [picks])
  const shown = Math.min(at, Math.max(0, weeks.length - 1))
  const week = weeks[shown]
  const step = (by: number) => setAt((shown + by + weeks.length) % weeks.length)

  const tints = new Map(current.courses.map((course, i) => [course.code, i % 8]))

  function add(course: SavedCourse) {
    change({ ...current, courses: [...current.courses, course] })
    setActive(course.code)
  }
  function remove(code: string) {
    const before = current
    change({ ...current, courses: current.courses.filter(course => course.code !== code) })
    if (active === code) setActive(undefined)
    toast(`removed ${titles.get(code) ?? code}`, {
      action: { label: 'undo', onClick: () => change(before) },
    })
  }
  async function copy(text: string, said: string) {
    try {
      await navigator.clipboard.writeText(text)
      toast(said)
    } catch {
      toast.error('could not copy. try again.')
    }
  }
  /** The link holds this exact week: its slots, and the faculty shown. */
  function share() {
    if (!week) return
    const chosen = new Map(week.courses.map(course => [course.code, course.sections[0]!]))
    const hash = planHash({
      ...current,
      courses: current.courses.flatMap(course => {
        const section = chosen.get(course.code)
        if (!section) return []
        return {
          ...course,
          slots: section.slot ? [section.slot] : [],
          labs: section.lab ? [section.lab.slot] : [],
          faculty: section.faculty ? [section.faculty] : [],
        }
      }),
    })
    const url = `${window.location.origin}/planner#${hash}`
    if (navigator.share && matchMedia('(pointer: coarse)').matches)
      void navigator.share({ title: 'my timetable', url }).catch(() => {})
    else void copy(url, 'link copied')
  }
  function take(keep: boolean) {
    history.replaceState(null, '', '/planner')
    setVisiting(false)
    if (keep) localStorage.setItem(storeKey, JSON.stringify(current))
    else setPlan(savedPlan())
    setAt(0)
  }

  return (
    <Page>
      <PageBar title="course planner">
        {!session?.user && (
          <Link
            href="/login?callbackUrl=%2Fplanner"
            className="ml-auto grid min-h-10 place-items-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
          >
            sign in
          </Link>
        )}
      </PageBar>
      <div className="planner" data-side={side}>
        {visiting && (
          <div className="plan-visit" role="status">
            <span>someone shared this timetable</span>
            <button type="button" className="text-primary" onClick={() => take(true)}>
              use it
            </button>
            <button type="button" onClick={() => take(false)}>
              back to mine
            </button>
          </div>
        )}
        <div className="plan-sides">
          <Choice
            label="show"
            of={{ courses: 'courses', week: 'week' }}
            value={side}
            onChange={next => {
              setSide(next)
              setActive(undefined)
            }}
          />
        </div>

        <section className="plan-courses" aria-label="courses">
          <select
            aria-label="your school and the year you joined"
            value={current.list}
            className="plan-field"
            onChange={event => change({ ...current, list: event.target.value })}
          >
            {schools.map(school => (
              <optgroup key={school} label={school.toUpperCase()}>
                {courseLists
                  .filter(list => list.school === school)
                  .map(({ id, intake }) => (
                    <option key={id} value={id}>
                      {school.toUpperCase()}, {intake}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
          <AddCourse
            key={current.list}
            offered={loaded.lists.get(current.list)}
            browse={current.courses.length === 0}
            taken={new Set(current.courses.map(course => course.code))}
            onAdd={code => add({ code, list: current.list, faculty: [], slots: [], labs: [] })}
            onAddOwn={(title, slot) =>
              add({
                code: 'own-' + Date.now().toString(36),
                title,
                slot,
                faculty: [],
                slots: [],
                labs: [],
              })
            }
          />
          {loaded.failed && (
            <p className="text-muted-foreground">
              the course list did not load.{' '}
              <button type="button" className="min-h-11 text-primary" onClick={loaded.retry}>
                try again
              </button>
            </p>
          )}
          <ul className="grid gap-1">
            {current.courses.map(course => {
              const pick = picks.find(({ code }) => code === course.code)
              const placed = week?.courses.find(({ code }) => code === course.code)
              const on = active === course.code
              const others = placed ? placed.sections.length - 1 : 0
              return (
                <li
                  key={course.code}
                  className="plan-course"
                  data-open={on || undefined}
                  data-tint={tints.get(course.code)}
                >
                  <div className="flex">
                    <button
                      type="button"
                      className="plan-head"
                      aria-expanded={on}
                      disabled={!pick}
                      onClick={() => {
                        setActive(on ? undefined : course.code)
                        setPreview([])
                      }}
                    >
                      <span>{pick?.title ?? course.title ?? course.code}</span>
                      <span className="text-sm text-muted-foreground">
                        {placed
                          ? [slotLabel(placed), placed.sections[0]!.faculty]
                              .filter(Boolean)
                              .join(' · ') + (others ? ` +${others}` : '')
                          : pick
                            ? 'not placed'
                            : loaded.ready
                              ? 'not offered this semester'
                              : ' '}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="plan-remove"
                      aria-label={`remove ${pick?.title ?? course.code}`}
                      onClick={() => remove(course.code)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                  {on && pick && !course.slot && (
                    <CourseChoices
                      pick={pick}
                      open={open}
                      onChange={part => changeCourse(course.code, part)}
                      onPreview={setPreview}
                    />
                  )}
                </li>
              )
            })}
          </ul>
          <p className="text-sm text-muted-foreground">
            {listedSemester} sections, from{' '}
            <a
              className="text-primary"
              href="https://ffcs.codechefvit.com"
              target="_blank"
              rel="noreferrer"
            >
              ffcs-inator
            </a>
            . check VTOP before you register.
          </p>
        </section>

        <section className="plan-week" aria-label="week">
          <div className="plan-bar">
            {weeks.length > 1 ? (
              <div className="plan-steps">
                <button type="button" aria-label="previous timetable" onClick={() => step(-1)}>
                  <ChevronLeft size={18} />
                </button>
                <p aria-live="polite">
                  {(shown + 1).toLocaleString('en-IN')} of{' '}
                  {more ? 'many' : weeks.length.toLocaleString('en-IN')}
                </p>
                <button type="button" aria-label="next timetable" onClick={() => step(1)}>
                  <ChevronRight size={18} />
                </button>
              </div>
            ) : (
              <p aria-live="polite" className="plan-said">
                {problem?.text ??
                  (week ? 'the only one that fits' : 'add your courses to see your week')}
              </p>
            )}
            {current.courses.length > 0 && (
              <div className="plan-hours">
                <select
                  aria-label="earliest class"
                  value={hours.from}
                  onChange={event =>
                    change({ ...current, hours: { ...hours, from: Number(event.target.value) } })
                  }
                >
                  {hoursFrom.map(time => (
                    <option key={time} value={time}>
                      from {hour(time)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="latest class"
                  value={hours.until}
                  onChange={event =>
                    change({ ...current, hours: { ...hours, until: Number(event.target.value) } })
                  }
                >
                  {hoursUntil.map(time => (
                    <option key={time} value={time}>
                      to {hour(time)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {week && (
              <div className="plan-send">
                <button
                  type="button"
                  aria-label="copy as a list"
                  title="copy as a list"
                  onClick={() => void copy(asText(week.courses, titles), 'list copied')}
                >
                  <Copy size={18} />
                </button>
                <button type="button" aria-label="share" title="share" onClick={share}>
                  <Share size={18} />
                </button>
              </div>
            )}
          </div>
          <WeekGrid
            courses={week?.courses ?? []}
            titles={titles}
            active={active}
            preview={preview}
            tints={tints}
            off={hours.off}
            onDay={day =>
              change({
                ...current,
                hours: {
                  ...hours,
                  off: hours.off.includes(day)
                    ? hours.off.filter(d => d !== day)
                    : [...hours.off, day],
                },
              })
            }
            onPick={code => {
              setActive(active === code ? undefined : code)
              setPreview([])
            }}
          />
        </section>
      </div>
    </Page>
  )
}
