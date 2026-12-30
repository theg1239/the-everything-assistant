'use client'

import { useState } from 'react'
import { Search } from '@/components/icons'
import { ArtifactContent } from '@/components/artifact-display'
import { getArtifactConfig } from '@/components/artifacts/results'
import { asRecord, readArray } from '@/components/narrow'
import { Bones } from '@/components/ui/pending'
import { Steady } from '@/components/ui/steady'
import { Choice } from './choice'
import { useLookup } from './use-lookup'

type Args = Record<string, string>
type Kind = {
  tool: string
  ask: string
  empty: string
  /** What to load before anything is typed. */
  first?: Args
  by?: Record<string, string>
  args: (text: string, by: string) => Args | null
}

/** "dbms cat 1 2023" is a course, an exam and a year. */
function paperQuery(text: string): Args | null {
  const exam = text.match(/\b(?:cat[\s-]?([12])|(fat|quiz))\b/i)
  const year = text.match(/\b(20\d{2})(?:\s*[-–/]\s*(?:20)?\d{2})?\b/)
  const course = text
    .replace(exam?.[0] ?? '', ' ')
    .replace(year?.[0] ?? '', ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (course.length < 2) return null
  return {
    course,
    ...(exam && { examType: exam[1] ? 'cat' + exam[1] : exam[2]!.toLowerCase() }),
    ...(year && { year: year[1]! }),
  }
}

export const finders = {
  'past papers': {
    tool: 'findPastPapers',
    ask: 'course name or code',
    empty: 'no papers found',
    args: paperQuery,
  },
  syllabi: {
    tool: 'getSyllabus',
    ask: 'course name or code',
    empty: 'no syllabus found',
    args: query => ({ query }),
  },
  faculty: {
    tool: 'getFacultyInfo',
    ask: 'search faculty',
    empty: 'nobody found',
    by: { facultyName: 'name', department: 'department', courseQuery: 'course' },
    args: (text, by) => ({ [by]: text }),
  },
  placements: {
    tool: 'getPlacementInfo',
    ask: 'company',
    empty: 'no offers found',
    first: {},
    by: {
      all: 'all',
      Vellore: 'main',
      Chennai: 'chennai',
      Amaravati: 'amaravati',
      Bhopal: 'bhopal',
    },
    args: (text, campus) => ({
      ...(text && { companyFilter: text }),
      ...(campus !== 'all' && { campus }),
    }),
  },
} satisfies Record<string, Kind>

export function Finder({ name, courses }: { name: keyof typeof finders; courses: string[] }) {
  const kind: Kind = finders[name]
  const [text, setText] = useState('')
  const [by, setBy] = useState(Object.keys(kind.by ?? { '': '' })[0]!)
  const [args, setArgs] = useState<Args | null | undefined>(kind.first)
  const needsCourse = args === null
  const { data, isFetching, error } = useLookup(kind.tool, args ?? undefined)
  const missing =
    data &&
    (data.success === false ||
      asRecord(asRecord(data.data)?.statistics)?.['Total Offers'] === '0' ||
      [data.papers, data.faculty].some(list => list && !readArray(list).length))
  function find(query: string, how = by) {
    const wanted = query.trim()
    if (!wanted && !kind.first) return setArgs(undefined)
    setArgs(kind.args(wanted, how))
  }
  const own = name === 'past papers' || name === 'syllabi' ? courses : []
  return (
    <>
      <form
        role="search"
        className="flex items-center gap-1 rounded-2xl bg-well p-1 pl-4 shadow-press"
        onSubmit={e => {
          e.preventDefault()
          find(text)
        }}
      >
        <input
          aria-label={kind.ask}
          placeholder={kind.ask}
          value={text}
          maxLength={200}
          enterKeyHint="search"
          autoComplete="off"
          onChange={e => {
            if (needsCourse) setArgs(undefined)
            setText(e.target.value)
          }}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground focus-visible:!outline-none"
        />
        <button
          type="submit"
          aria-label="search"
          className="grid size-11 shrink-0 place-items-center rounded-xl text-primary hover:bg-secondary"
        >
          <Search size={18} />
        </button>
      </form>
      {kind.by && (
        <div className="-mx-5 overflow-x-auto px-5 [scrollbar-width:none]">
          <div className="w-fit">
            <Choice
              label={name === 'placements' ? 'campus' : 'search by'}
              of={kind.by}
              value={by}
              onChange={how => {
                setBy(how)
                if (args) find(text, how)
              }}
            />
          </div>
        </div>
      )}
      {!args && own.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {own.map(course => (
            <button
              key={course}
              type="button"
              className="min-h-10 rounded-full border px-4 text-left text-sm text-muted-foreground transition-colors duration-150 hover:border-primary/60 hover:text-foreground"
              onClick={() => {
                const query = needsCourse ? course + ' ' + text.trim() : course
                setText(query)
                find(query)
              }}
            >
              {course}
            </button>
          ))}
        </div>
      )}
      {args !== undefined && (
        <Steady className="-mx-4 min-h-[17.5rem] tabular-nums">
          {needsCourse ? (
            <p role="status" className="px-4 py-10 text-center text-muted-foreground">
              add a course name or code
            </p>
          ) : isFetching && !data ? (
            <Bones of="results" widths={[52, 88, 74, 82, 60]} className="px-4 pt-4" />
          ) : error || !data || missing ? (
            <p role="status" className="px-4 py-10 text-center text-muted-foreground">
              {error ? error.message : kind.empty}
            </p>
          ) : (
            <div className="rise">
              <ArtifactContent result={getArtifactConfig(data, kind.tool)} />
            </div>
          )}
        </Steady>
      )}
    </>
  )
}
