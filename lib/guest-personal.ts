/**
 * Detects when a guest asks for their own personal VTOP data (attendance, grades,
 * marks, timetable, hostel room, nightslip/leave, fee receipts, digital assignments)
 * while ignoring general VIT policy/campus questions (e.g. "how does grading work?",
 * "minimum attendance requirement at VIT").
 *
 * Used both on the server (to give an instant, honest preview + sign-in metadata
 * without burning a guest message) and on the client (to render the inline
 * "continue with google" action inside the assistant reply).
 */

export type PersonalVtopTopic =
  | 'attendance'
  | 'grades'
  | 'marks'
  | 'timetable'
  | 'hostel'
  | 'exams'
  | 'fees'
  | 'assignments'
  | 'vtop'

export interface PersonalVtopIntent {
  topic: PersonalVtopTopic
  originalQuestion: string
  previewReply: string
}

const GENERAL_POLICY_GUARD =
  /\b(how does|how is|how are|explain|what is the|what are the|rules?|policy|policies|minimum|criteria|requirement|system|structure|work\??|works\??|calculated|facilities|categories|options|about vit)\b/i

const PERSONAL_POSSESSIVE = /\b(my|mine|i have|do i|am i|for me|check me|show me my|get me my|tell me my)\b/i

interface TopicMatcher {
  topic: PersonalVtopTopic
  pattern: RegExp
  /** If true, requires personal framing (`my ...`, `do i have ...`) to avoid matching general queries. */
  requirePersonal?: boolean
  previewReply: string
}

const MATCHERS: TopicMatcher[] = [
  {
    topic: 'attendance',
    pattern: /\b(attendance|classes? i can skip|bunk|debarred)\b/i,
    requirePersonal: true,
    previewReply:
      'sign in with Google and link VTOP to see your live attendance percentage for every course, classes attended vs. total, and how many you can miss before hitting 75%.',
  },
  {
    topic: 'grades',
    pattern: /\b(grades?|cgpa|gpa|grade history|transcript)\b/i,
    requirePersonal: true,
    previewReply:
      'sign in with Google and link VTOP to pull your semester grades, credits earned, and cumulative CGPA breakdown.',
  },
  {
    topic: 'marks',
    pattern: /\b(marks?|cat[\s-]?[12]\s+marks?|fat\s+marks?|internals?|weightage marks?)\b/i,
    requirePersonal: true,
    previewReply:
      'sign in with Google and link VTOP to check your CAT, FAT, quiz, and lab marks along with course weightage totals.',
  },
  {
    topic: 'timetable',
    pattern: /\b(timetable|time table|schedule|classes? (today|tomorrow|on \w+)|next class|last class)\b/i,
    requirePersonal: true,
    previewReply:
      'sign in with Google and link VTOP to view your personal slot timetable, room numbers, faculty names, and upcoming classes.',
  },
  {
    topic: 'hostel',
    pattern: /\b(hostel details?|room number|bed number|night\s?slip|leave (status|application)|outing)\b/i,
    requirePersonal: true,
    previewReply:
      'sign in with Google and link VTOP to view your hostel block, room allocation, nightslip history, and leave approval status.',
  },
  {
    topic: 'exams',
    pattern: /\b(upcoming exams?|next exam|exam schedule|seating|seat number|exam venue)\b/i,
    requirePersonal: true,
    previewReply:
      'sign in with Google and link VTOP to see your personalized CAT/FAT exam dates, slots, venue, and seat number.',
  },
  {
    topic: 'fees',
    pattern: /\b(fee receipts?|pending fees?|library dues?|dues?)\b/i,
    requirePersonal: true,
    previewReply:
      'sign in with Google and link VTOP to check your fee receipts, payment history, and any pending library or hostel dues.',
  },
  {
    topic: 'assignments',
    pattern: /\b(digital assignments?|pending da\b|my da\b|da deadlines?|class messages?|course page materials?)\b/i,
    requirePersonal: true,
    previewReply:
      'sign in with Google and link VTOP to see your pending digital assignments, submission deadlines, and faculty class messages.',
  },
  {
    topic: 'vtop',
    pattern: /\b(my vtop|vtop account|vtop profile|vtop data|check vtop|sync vtop)\b/i,
    requirePersonal: false,
    previewReply:
      'sign in with Google and link VTOP to pull your attendance, marks, grades, timetable, exam venues, and hostel status right in chat.',
  },
]

/** Imperative personal VTOP shortcuts like "check attendance", "show grades", "check nightslip status". */
const DIRECT_IMPERATIVE_PERSONAL =
  /^(check|show|get|fetch|pull|view)\s+(my\s+)?(attendance|grades?|marks?|cgpa|timetable|time table|night\s?slip|leave status|fee receipts?|library dues?|hostel details?|digital assignments?|upcoming exams?)\b/i

export function detectPersonalVtopIntent(rawText: string): PersonalVtopIntent | null {
  const text = rawText.trim()
  if (!text || text.length > 500) return null

  const hasPersonalFraming =
    PERSONAL_POSSESSIVE.test(text) || DIRECT_IMPERATIVE_PERSONAL.test(text)

  // If the question has general policy phrasing without personal framing, never hijack it.
  if (!hasPersonalFraming && GENERAL_POLICY_GUARD.test(text)) {
    return null
  }

  for (const matcher of MATCHERS) {
    if (!matcher.pattern.test(text)) continue
    if (matcher.requirePersonal && !hasPersonalFraming) continue
    return {
      topic: matcher.topic,
      originalQuestion: text,
      previewReply: matcher.previewReply,
    }
  }

  return null
}

/**
 * Validates that a saved pending question is safe to auto-send after sign-in:
 * plain single-turn text, reasonable length, no control characters.
 */
export function sanitizePendingGuestQuestion(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
  if (!cleaned || cleaned.length > 500) return null
  return cleaned
}
