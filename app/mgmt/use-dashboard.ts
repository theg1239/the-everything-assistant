import { useEffect, useRef, useState } from 'react'
import { dashboardSchema } from '@/types/api/mgmt'
import { readJson } from '@/lib/http'
import type { Dashboard, History } from './types'

const chartLifetime = 300000

export function useDashboard(
  initial: Dashboard & { history: History },
  showDetails: boolean,
  enabled: boolean
) {
  const [data, setData] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [denied, setDenied] = useState(false)
  const historyAt = useRef(Date.now())
  const detailsAt = useRef(0)

  useEffect(() => {
    if (!enabled || denied) return
    let timer: ReturnType<typeof setTimeout>
    let request: AbortController | undefined
    const schedule = () => {
      timer = setTimeout(refresh, 10000)
    }

    async function refresh() {
      if (document.hidden || request) return
      const controller = new AbortController()
      request = controller
      try {
        const params = new URLSearchParams()
        if (Date.now() - historyAt.current >= chartLifetime) params.set('history', '1')
        if (showDetails && Date.now() - detailsAt.current >= chartLifetime)
          params.set('details', '1')
        const response = await fetch('/api/stats?' + params, {
          signal: controller.signal,
          cache: 'no-store',
        })
        if (response.status === 403 || response.status === 503) {
          setDenied(true)
          return
        }
        if (!response.ok) throw new Error('Refresh failed')
        const next = await readJson(response, dashboardSchema)
        if (controller.signal.aborted) return
        if (next.history) historyAt.current = Date.now()
        if (next.details) detailsAt.current = Date.now()
        setData(prev => ({
          ...next,
          history: next.history ?? prev.history,
          details: next.details ?? prev.details,
        }))
        setError(null)
      } catch {
        if (!controller.signal.aborted) setError('Unable to refresh. Retrying in 10 seconds.')
      } finally {
        if (!controller.signal.aborted) {
          request = undefined
          schedule()
        }
      }
    }

    function stop() {
      clearTimeout(timer)
      request?.abort()
      request = undefined
    }
    function onVisibility() {
      stop()
      if (!document.hidden) void refresh()
    }
    if (!document.hidden) {
      if (showDetails && Date.now() - detailsAt.current >= chartLifetime) void refresh()
      else schedule()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled, denied, showDetails])
  return { data, error, denied }
}
