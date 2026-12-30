import { config } from 'zod'

config({ jitless: true })

const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST

function initPostHog(key: string) {
  void import('posthog-js')
    .then(({ default: posthog }) => {
      posthog.init(key, {
        api_host: posthogHost,
        defaults: '2025-05-24',
      })
    })
    .catch((error: unknown) => {
      if (process.env.NODE_ENV !== 'production') {
        console.warn('PostHog failed to load', error)
      }
    })
}

if (posthogKey) {
  const start = () => initPostHog(posthogKey)
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(start, { timeout: 4000 })
  } else {
    window.setTimeout(start, 1500)
  }
} else if (process.env.NODE_ENV !== 'production') {
  console.warn('NEXT_PUBLIC_POSTHOG_KEY is not set; PostHog not initialized.')
}
