import { useEffect, useState } from 'react'

export function useEarly<T>(load: () => Promise<T>, wanted: boolean, idle = true) {
  const [part, setPart] = useState<T>()
  useEffect(() => {
    if (part) return
    const start = () =>
      void load().then(
        value => setPart(() => value),
        () => {}
      )
    if (wanted) return start()
    if (!idle) return
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(start, { timeout: 8000 })
      return () => window.cancelIdleCallback(id)
    }
    const id = window.setTimeout(start, 2000)
    return () => window.clearTimeout(id)
  }, [load, part, wanted, idle])
  return part
}
