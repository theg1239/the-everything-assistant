import type { PageMarks } from '../campus/types'

export type MarkChanges = {
  [K in keyof PageMarks]: Record<string, PageMarks[K][string] | null>
}

function changes<T>(before: Record<string, T>, after: Record<string, T>) {
  const changed: [string, T | null][] = []
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const value = after[key]
    if (value === before[key]) continue
    changed.push([
      key,
      !Object.hasOwn(after, key) || (typeof value === 'number' && !Number.isFinite(value))
        ? null
        : value!,
    ])
  }
  return Object.fromEntries(changed)
}

export function changedMarks(before: PageMarks, after: PageMarks): MarkChanges {
  return {
    ticks: changes(before.ticks, after.ticks),
    answers: changes(before.answers, after.answers),
    inputs: changes(before.inputs, after.inputs),
  }
}

export function combineChanges(older: MarkChanges | undefined, newer: MarkChanges): MarkChanges {
  return {
    ticks: { ...older?.ticks, ...newer.ticks },
    answers: { ...older?.answers, ...newer.answers },
    inputs: { ...older?.inputs, ...newer.inputs },
  }
}

export function renameTicks(marks: PageMarks, renamed: { from: string; to: string }[] = []) {
  const ticks = { ...marks.ticks }
  for (const { from } of renamed) delete ticks[from]
  for (const { from, to } of renamed) if (from in marks.ticks) ticks[to] = marks.ticks[from]!
  return { ...marks, ticks }
}

export function applyMarks(saved: PageMarks, patch: MarkChanges): PageMarks {
  function apply<T>(values: Record<string, T>, edits: Record<string, T | null>) {
    const merged = { ...values }
    for (const [key, value] of Object.entries(edits)) {
      if (value === null) delete merged[key]
      else merged[key] = value
    }
    return merged
  }
  return {
    ticks: apply(saved.ticks, patch.ticks),
    answers: apply(saved.answers, patch.answers),
    inputs: apply(saved.inputs, patch.inputs),
  }
}
