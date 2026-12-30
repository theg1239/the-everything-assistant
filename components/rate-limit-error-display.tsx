'use client'

import { createPortal } from 'react-dom'
import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Clock, User, X, Zap } from '@/components/icons'
import { Button } from '@/components/ui/button'
import { useRateLimit } from '@/contexts/rate-limit-context'

export function RateLimitErrorDisplay() {
  const { rateLimitError, clearRateLimitError } = useRateLimit()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
    return () => setMounted(false)
  }, [])

  if (!mounted || !rateLimitError?.isRateLimit) return null

  const reset = rateLimitError.resetTime && new Date(rateLimitError.resetTime)
  const retry =
    reset && Number.isFinite(reset.getTime())
      ? `try again at ${reset.toLocaleTimeString().toLowerCase()}`
      : 'try again in a moment'

  const errorDisplay = (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
        onClick={clearRateLimitError}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-md mx-auto bg-card/95 backdrop-blur-lg border border-border rounded-2xl shadow-2xl"
          onClick={e => e.stopPropagation()}
        >
          <div className="flex items-center justify-between p-6 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-full bg-orange-500/10 ring-1 ring-orange-500/20">
                {rateLimitError.userLimit ? (
                  <User className="w-5 h-5 text-orange-500" />
                ) : (
                  <Zap className="w-5 h-5 text-orange-500" />
                )}
              </div>
              <h3 className="text-lg font-semibold text-foreground">
                {rateLimitError.userLimit ? 'personal limit reached' : 'service limit reached'}
              </h3>
            </div>

            <Button
              aria-label="close"
              onClick={clearRateLimitError}
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground hover:bg-muted/50 rounded-full"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          <p className="flex items-center gap-2 px-6 pb-6 text-sm text-muted-foreground">
            <Clock className="size-4" />
            {retry}
          </p>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )

  return createPortal(errorDisplay, document.body)
}
