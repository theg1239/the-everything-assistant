export function heldIn(year: string, ...labels: (string | undefined)[]) {
  const text = labels.filter(Boolean).join(' ')
  const session = /\b(20\d\d)\s*[-–/]\s*(?:20)?(\d\d)\b/.exec(text)
  const first = Number(session?.[1])
  if (!session || Number(session[2]) !== (first + 1) % 100) return text.includes(year)
  if (/\bfall\b/i.test(text)) return year === String(first)
  if (/\b(?:winter|summer)\b/i.test(text)) return year === String(first + 1)
  return year === String(first) || year === String(first + 1)
}
