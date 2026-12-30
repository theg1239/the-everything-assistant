import { useId, useState, type FormEvent } from 'react'
import { Plus, Search } from '@/components/icons'
import type { Offered } from '@/lib/planner/offered'
import { isSlot, slotNames } from '@/lib/planner/slots'

/** Finds a course in the list, or takes one the list does not have. */
export function AddCourse({
  offered,
  browse,
  taken,
  onAdd,
  onAddOwn,
}: {
  offered: Offered[] | undefined
  /** Shows the whole list in place, for someone who has not picked anything yet. */
  browse: boolean
  taken: Set<string>
  onAdd: (code: string) => void
  onAddOwn: (title: string, slot: string) => void
}) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [own, setOwn] = useState(false)
  const [problem, setProblem] = useState('')
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const [looking, setLooking] = useState(false)
  const found = (offered ?? []).filter(course => {
    const text = `${course.code} ${course.labCode ?? ''} ${course.title}`.toLowerCase()
    return words.every(word => text.includes(word))
  })
  const shown = words.length > 0 || looking || browse

  function leaveOwn() {
    setOwn(false)
    setLooking(false)
    setQuery('')
    setProblem('')
  }

  function addOwn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title')).trim()
    const slots = slotNames(String(form.get('slot')))
    const wrong = slots.find(slot => !isSlot(slot))
    if (!slots.length || wrong) {
      setProblem(wrong ? `${wrong} is not a slot.` : 'add its slot, like A1+TA1.')
      return
    }
    onAddOwn(title, slots.join('+'))
    leaveOwn()
  }

  if (own)
    return (
      <form className="grid gap-2" onSubmit={addOwn}>
        <input
          autoFocus
          required
          name="title"
          maxLength={120}
          aria-label="course name"
          placeholder="course name"
          defaultValue={query}
          className="plan-field"
        />
        <input
          name="slot"
          maxLength={60}
          aria-label="slot"
          aria-describedby={id}
          placeholder="slot, like A1+TA1"
          autoCapitalize="characters"
          className="plan-field"
        />
        <p id={id} role="alert" className="text-sm text-destructive empty:hidden">
          {problem}
        </p>
        <div className="flex gap-2">
          <button className="min-h-11 rounded-xl bg-primary px-4 text-primary-foreground">
            add
          </button>
          <button type="button" className="plan-quiet px-3" onClick={leaveOwn}>
            cancel
          </button>
        </div>
      </form>
    )

  return (
    <div
      role="search"
      className="relative block"
      onFocus={() => setLooking(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) setLooking(false)
      }}
      onKeyDown={event => {
        if (event.key !== 'Escape') return
        setQuery('')
        setLooking(false)
      }}
    >
      <Search
        size={17}
        className="pointer-events-none absolute left-3.5 top-3.5 text-muted-foreground"
      />
      <input
        type="search"
        value={query}
        onChange={event => setQuery(event.target.value)}
        aria-label="add a course by name or code"
        placeholder="add a course by name or code"
        className="plan-field !pl-10"
      />
      {shown && offered && (
        <ul className="plan-results" data-in-place={browse || undefined} tabIndex={-1}>
          {found.map(course => (
            <li key={course.code}>
              <button
                type="button"
                disabled={taken.has(course.code)}
                onClick={() => {
                  onAdd(course.code)
                  setQuery('')
                  setLooking(false)
                }}
              >
                <span className="min-w-0 flex-1">{course.title}</span>
                <span className="text-sm text-muted-foreground">
                  {taken.has(course.code) ? 'added' : course.code}
                </span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => setOwn(true)}>
              <Plus size={16} />
              {words.length && !found.length
                ? `add “${query.trim()}” yourself`
                : 'something not listed'}
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}
