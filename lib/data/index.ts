import type { JsonValue } from '@/types/tools'
import { academicCalendar } from './academic-calendar'
import { currentStatus } from './current-status'
import { examSchedule } from './exam-schedule'
import { holidays } from './holidays'
import { latestEvents } from './latest-events'
import { workingSaturdays } from './working-saturdays'

export interface ContextData {
  section: string
  title: string
  lastUpdated: string
  priority: 'high' | 'medium' | 'low'
  content: string
  metadata?: Record<string, JsonValue>
}

export function getAllContextData(): ContextData[] {
  return [currentStatus, academicCalendar, examSchedule, workingSaturdays, latestEvents, holidays]
}

export function getHighPriorityContextData(): ContextData[] {
  const highPriority = getAllContextData().filter(data => data.priority === 'high')
  console.log(
    '[getHighPriorityContextData] High priority sections:',
    highPriority.map(d => d.section)
  )
  return highPriority
}

export function getFormattedContextForAI(includeAll: boolean = false): string {
  const data = includeAll ? getAllContextData() : getHighPriorityContextData()
  if (data.length === 0) {
    console.warn('[getFormattedContextForAI] No context data to format')
    return ''
  }
  console.log('[getFormattedContextForAI] Formatting', data.length, 'sections')
  const sections = data
    .sort((a, b) => {
      const priorityOrder = { high: 3, medium: 2, low: 1 }
      return priorityOrder[b.priority] - priorityOrder[a.priority]
    })
    .map(section => {
      return `## ${section.title}\nLast Updated: ${section.lastUpdated}\n\n${section.content}\n\n---`
    })
    .join('\n\n')
  return `# Current VIT Context Data\n\n${sections}\n\nNote: This data is automatically updated and should be referenced for the most current information about VIT Vellore.`
}

// Individual exports for direct access
export { academicCalendar, currentStatus, examSchedule, holidays, latestEvents, workingSaturdays }
