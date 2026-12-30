const personalTopics: [RegExp, string][] = [
  [/\b(attendance|classes? i can skip|bunk|debarred)\b/i, 'attendance'],
  [/\b(grades?|cgpa|gpa|transcript)\b/i, 'grades'],
  [/\b(marks?|internals?)\b/i, 'marks'],
  [/\b(upcoming exams?|next exam|exam schedule|seating|seat number|exam venue)\b/i, 'exam details'],
  [
    /\b(time ?table|schedule|classes? (today|tomorrow|on \w+)|next class|last class)\b/i,
    'timetable',
  ],
  [
    /\b(hostel details?|room number|bed number|night ?slip|leave (status|application)|outing)\b/i,
    'hostel details',
  ],
  [/\b(fee receipts?|pending fees?|dues?)\b/i, 'fees'],
  [
    /\b(digital assignments?|pending da|my da|da deadlines?|class messages?|course page materials?)\b/i,
    'assignments',
  ],
]

export function detectPersonalVtopIntent(text: string) {
  if (text.length > 500) return null
  if (/\b(my vtop|vtop account|vtop profile|vtop data|check vtop|sync vtop)\b/i.test(text)) {
    return 'sign in to link VTOP.'
  }
  if (!/\b(my|mine|i have|do i|am i|for me)\b|^(check|show|get|fetch|pull|view)\s/i.test(text))
    return null
  const topic = personalTopics.find(([pattern]) => pattern.test(text))
  return topic ? `link VTOP to see your ${topic[1]}.` : null
}

export function sanitizePendingGuestQuestion(raw: unknown) {
  if (typeof raw !== 'string') return null
  const text = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
  return text && text.length <= 500 ? text : null
}
