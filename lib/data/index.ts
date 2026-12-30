import type { JsonValue } from '@/types/tools'
import { academicCalendar } from './academic-calendar'
import { examSchedule } from './exam-schedule'
import { holidays } from './holidays'
import { workingSaturdays } from './working-saturdays'

export interface ContextData {
  section: string
  title: string
  lastUpdated: string
  priority: 'high' | 'medium' | 'low'
  content: string
  metadata?: Record<string, JsonValue>
}

const order = { high: 0, medium: 1, low: 2 }
const sections: ContextData[] = [academicCalendar, examSchedule, workingSaturdays, holidays].sort(
  (a, b) => order[a.priority] - order[b.priority]
)

export function getContextForAIPrompt({
  includeAll,
  maxLength,
}: {
  includeAll: boolean
  maxLength: number
}) {
  const text = sections
    .filter(({ priority }) => includeAll || priority === 'high')
    .map(
      ({ title, lastUpdated, content }) =>
        `## ${title}\nLast Updated: ${lastUpdated}\n\n${content}\n\n---`
    )
    .join('\n\n')
  const whole = `# Current VIT Context Data\n\n${text}`
  return whole.length > maxLength
    ? whole.slice(0, maxLength) + '\n\n[Content truncated for length...]'
    : whole
}
