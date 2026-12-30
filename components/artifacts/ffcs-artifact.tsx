import React, { useState, useEffect, useMemo, useId } from 'react'
import { Course, FFCSToolData, getCourseData } from '@/lib/ffcs-tool'
import TimetableGrid, { TimetableEntry, TimetableSchema } from '../timetable-grid'
import { v4 as uuidv4 } from 'uuid'
import { Calendar, X } from '@/components/icons'
import { isRecord } from '../narrow'
import { readPreHydrationValue, useHydrationSafeField } from '@/lib/hydration-safe'

const isTimetableEntry = (value: unknown): value is TimetableEntry =>
  isRecord(value) && typeof value.id === 'string' && isRecord(value.course)

const isTimetableSchema = (value: unknown): value is TimetableSchema =>
  isRecord(value) && Array.isArray(value.theory) && Array.isArray(value.lab)

async function fetchTimetableSchema(campus: string): Promise<TimetableSchema> {
  const schemaResponse = await fetch(`/ffcs/schemas/${campus}.json`)
  if (!schemaResponse.ok) {
    throw new Error('Failed to load timetable schema')
  }
  const schemaData: unknown = await schemaResponse.json()
  if (!isTimetableSchema(schemaData)) {
    throw new Error('Invalid timetable schema')
  }
  return schemaData
}

const SCHOOLS = ['smec', 'score', 'scope', 'sbst', 'sce', 'scheme', 'select', 'sense'] as const
type School = (typeof SCHOOLS)[number]

const DEFAULT_SCHOOL: School = 'smec'

const isSchool = (value: string | null): value is School => SCHOOLS.some(school => school === value)

const FFCSArtifact: React.FC = () => {
  const schoolSelectId = useId()
  const [school, setSchool] = useState<School>(() => {
    if (typeof window === 'undefined') return DEFAULT_SCHOOL
    // A change made before hydration wins, then the saved choice, then the default.
    const preHydration = readPreHydrationValue(schoolSelectId) ?? null
    if (isSchool(preHydration) && preHydration !== DEFAULT_SCHOOL) return preHydration
    const saved = localStorage.getItem('ffcs_school')
    return isSchool(saved) ? saved : DEFAULT_SCHOOL
  })
  const campus = 'vellore'
  const [courseData, setCourseData] = useState<FFCSToolData>({ allCourses: [], uniqueCourses: [] })
  const [timetableSchema, setTimetableSchema] = useState<TimetableSchema | null>(null)
  const [loading, setLoading] = useState(true)
  const {
    id: searchInputId,
    value: searchQuery,
    setValue: setSearchQuery,
  } = useHydrationSafeField()
  const [searchResults, setSearchResults] = useState<Course[]>([])
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null)
  const [timetable, setTimetable] = useState<TimetableEntry[]>([])
  const [showTimetable, setShowTimetable] = useState(false)

  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.setItem('ffcs_school', school)
    }
  }, [school])

  useEffect(() => {
    const loadData = async () => {
      setLoading(true)
      setSelectedCourse(null)
      setTimetableSchema(null)

      const savedTimetable = localStorage.getItem(`ffcs_timetable_${school}`)
      if (savedTimetable) {
        const parsed: unknown = JSON.parse(savedTimetable)
        setTimetable(Array.isArray(parsed) ? parsed.filter(isTimetableEntry) : [])
      } else {
        setTimetable([])
      }

      try {
        // Independent requests: load the courses and the timetable schema together.
        const [data, schemaData] = await Promise.all([
          getCourseData(school),
          fetchTimetableSchema(campus),
        ])
        setCourseData(data)
        setTimetableSchema(schemaData)
      } catch (error) {
        console.error(`Failed to load courses or schema for ${campus}:`, error)
        setCourseData({ allCourses: [], uniqueCourses: [] })
        setTimetableSchema(null)
      }
      setLoading(false)
    }
    loadData()
  }, [school])

  useEffect(() => {
    localStorage.setItem(`ffcs_timetable_${school}`, JSON.stringify(timetable))
  }, [timetable, campus])

  useEffect(() => {
    if (!searchQuery) {
      setSearchResults([])
      return
    }
    const results = courseData.uniqueCourses.filter(
      course =>
        course.CODE.toLowerCase().includes(searchQuery.toLowerCase()) ||
        course.TITLE.toLowerCase().includes(searchQuery.toLowerCase())
    )
    setSearchResults(results.slice(0, 100))
  }, [searchQuery, courseData.uniqueCourses])

  const availableSlots = useMemo(() => {
    if (!selectedCourse) return []
    return courseData.allCourses.filter(
      c => c.CODE === selectedCourse.CODE && c.TITLE === selectedCourse.TITLE
    )
  }, [selectedCourse, courseData.allCourses])

  const parseSlots = (slotStr: string): string[] => slotStr.split('+')

  const checkConflict = (newCourse: Course): boolean => {
    const newSlots = parseSlots(newCourse.SLOT)
    const currentSlots = new Set(timetable.flatMap(entry => parseSlots(entry.course.SLOT)))
    return newSlots.some(slot => currentSlots.has(slot))
  }

  const addToTimetable = (courseToAdd: Course) => {
    if (checkConflict(courseToAdd)) {
      alert(`Conflict detected! Cannot add ${courseToAdd.CODE} in slot ${courseToAdd.SLOT}.`)
      return
    }
    setTimetable(prev => [...prev, { id: uuidv4(), course: courseToAdd }])
  }

  const removeFromTimetable = (id: string) => {
    setTimetable(prev => prev.filter(item => item.id !== id))
  }

  const handleSelectCourse = (course: Course) => {
    setSelectedCourse(course)
    setSearchQuery('')
    setSearchResults([])
  }

  return (
    <div className="p-4 bg-popover text-foreground rounded-[20px] [&_button]:min-h-11 [&_input]:min-h-11 [&_select]:min-h-11">
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
        <h2 className="text-2xl font-bold">course planner</h2>
        <button
          onClick={() => setShowTimetable(true)}
          className="flex items-center gap-2 bg-primary text-primary-foreground font-medium py-2 px-4 rounded-xl"
        >
          <Calendar size={18} />
          view timetable
          {timetable.length > 0 && (
            <span className="bg-popover text-foreground text-xs font-semibold rounded-full h-5 w-5 flex items-center justify-center">
              {timetable.length}
            </span>
          )}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-card p-4 rounded-lg space-y-4">
          <h3 className="text-xl font-semibold">choose a course</h3>
          <select
            aria-label="school"
            id={schoolSelectId}
            value={school}
            onChange={e => {
              const next = e.target.value
              if (isSchool(next)) setSchool(next)
            }}
            className="w-full bg-secondary border border-edge rounded-md p-2"
          >
            <option value="smec">SMEC</option>
            <option value="score">SCORE</option>
            <option value="scope">SCOPE</option>
            <option value="sbst">SBST</option>
            <option value="sce">SCE</option>
            <option value="scheme">SCHEME</option>
            <option value="select">SELECT</option>
            <option value="sense">SENSE</option>
          </select>

          <div className="relative">
            <input
              aria-label="course code or title"
              id={searchInputId}
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="course code or title"
              className="w-full bg-secondary border border-edge rounded-md p-2"
            />
            {searchQuery && (
              <div className="absolute z-10 w-full mt-1 bg-popover rounded-md shadow-float max-h-60 overflow-y-auto">
                {searchResults.map(course => (
                  <button
                    type="button"
                    key={course.CODE}
                    onClick={() => handleSelectCourse(course)}
                    className="w-full text-left p-3 cursor-pointer hover:bg-secondary border-b border-edge"
                  >
                    <p className="font-bold">{course.CODE}</p>
                    <p className="text-sm text-muted-foreground">{course.TITLE}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedCourse && (
            <div className="mt-4">
              <h4 className="font-bold text-lg">
                {selectedCourse.CODE} - {selectedCourse.TITLE}
              </h4>
              <p className="text-sm text-muted-foreground mb-2">available slots</p>
              <div className="max-h-48 overflow-y-auto bg-popover p-2 rounded-md">
                {availableSlots.map((slot, index) => (
                  <div
                    key={`${slot.SLOT}-${index}`}
                    className="p-2 border-b border-edge flex flex-wrap justify-between items-center gap-2"
                  >
                    <div>
                      <p className="font-semibold">{slot.SLOT}</p>
                      <p className="text-xs text-muted-foreground">{slot.FACULTY}</p>
                    </div>
                    <button
                      onClick={() => addToTimetable(slot)}
                      className="text-primary rounded-md px-3 py-1 text-xs font-semibold"
                    >
                      add
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-card p-4 rounded-lg">
          <h3 className="text-xl font-semibold mb-4">added courses</h3>
          <div className="max-h-96 overflow-y-auto bg-popover p-2 rounded-md">
            {timetable.length === 0 ? (
              <p className="text-muted-foreground text-center py-2">no courses yet</p>
            ) : (
              timetable.map(entry => (
                <div
                  key={entry.id}
                  className="p-3 border-b border-edge flex flex-wrap justify-between items-center gap-2"
                >
                  <div>
                    <p className="font-bold">
                      {entry.course.CODE} - {entry.course.TITLE}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {entry.course.FACULTY} |{' '}
                      <span className="font-semibold text-primary">{entry.course.SLOT}</span>
                    </p>
                  </div>
                  <button
                    onClick={() => removeFromTimetable(entry.id)}
                    className="text-primary rounded-md px-3 py-1 text-xs font-semibold"
                  >
                    remove
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {showTimetable && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-xl shadow-float w-full max-w-6xl h-full max-h-[90vh] flex flex-col">
            <div className="flex flex-wrap justify-between items-center gap-2 p-4 border-b border-edge">
              <h3 className="text-xl font-bold">timetable</h3>
              <button
                aria-label="close timetable"
                onClick={() => setShowTimetable(false)}
                className="grid size-11 place-items-center text-muted-foreground hover:text-foreground"
              >
                <X size={24} />
              </button>
            </div>
            <div className="p-4 overflow-auto">
              {timetableSchema ? (
                <TimetableGrid timetable={timetable} schema={timetableSchema} />
              ) : (
                <p className="text-center text-muted-foreground">Loading timetable view...</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default FFCSArtifact
