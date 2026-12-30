import { getAllContextData, getHighPriorityContextData, getFormattedContextForAI } from './index'

export function getCurrentVITContext(): string {
  try {
    const contextData = getContextForAIPrompt({
      includeAll: true,
      maxLength: 50000,
    })
    console.log('[getCurrentVITContext] Retrieved context data:', contextData?.slice(0, 200))
    if (!contextData || contextData.trim().length === 0) {
      console.warn('[getCurrentVITContext] No context data available')
      return '## CURRENT VIT INFORMATION\n(Context data not available at the moment)'
    }
    return contextData
  } catch (error) {
    console.error('Error loading VIT context:', error)
    return '## CURRENT VIT INFORMATION\n(Error loading current context data)'
  }
}

export function getContextForAIPrompt(
  options: {
    includeAll?: boolean
    maxLength?: number
    priorityFilter?: ('high' | 'medium' | 'low')[]
  } = {}
): string {
  const { includeAll = false, maxLength = 100000, priorityFilter } = options

  let contextData = includeAll ? getAllContextData() : getHighPriorityContextData()
  if (priorityFilter && Array.isArray(priorityFilter)) {
    contextData = contextData.filter(data => priorityFilter.includes(data.priority))
  }
  console.log('[getContextForAIPrompt] Context data count:', contextData.length)
  let formattedContext = getFormattedContextForAI(includeAll)
  if (formattedContext.length > maxLength) {
    console.warn('[getContextForAIPrompt] Context truncated to', maxLength, 'characters')
    formattedContext =
      formattedContext.substring(0, maxLength) + '\n\n[Content truncated for length...]'
  }
  return formattedContext
}
