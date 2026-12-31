export function yearsHeld(...labels: (string | undefined)[]) {
  const text = labels.filter(Boolean).join(' ')
  const session = /\b(20\d\d)\s*[-–/]\s*(?:20)?(\d\d)\b/.exec(text)
  const first = Number(session?.[1])
  if (!session || Number(session[2]) !== (first + 1) % 100)
    return [...new Set(text.match(/20\d\d/g))]
  if (/\bfall\b/i.test(text)) return [String(first)]
  if (/\b(?:winter|summer)\b/i.test(text)) return [String(first + 1)]
  return [String(first), String(first + 1)]
}

export const heldIn = (year: string, ...labels: (string | undefined)[]) =>
  yearsHeld(...labels).includes(year)
