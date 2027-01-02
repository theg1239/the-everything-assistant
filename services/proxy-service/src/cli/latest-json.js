'use strict'

const { z } = require('zod')

const latestSchema = z
  .object({
    version: z.string().min(1),
    killSwitch: z.number().int().min(0).max(4),
  })
  .loose()

class LatestJsonCache {
  constructor({ upstream, refreshMs, maxStaleMs, enabled, logger, fetchImpl = fetch }) {
    this.upstream = upstream
    this.refreshMs = refreshMs
    this.maxStaleMs = maxStaleMs
    this.enabled = enabled
    this.logger = logger
    this.fetchImpl = fetchImpl
    this.doc = null
    this.fetchedAt = 0
    this.lastError = null
    this.localUrl = null
    this.timer = null
  }

  setLocalUrl(url) {
    this.localUrl = url
  }

  refresh() {
    return (this.pending = this.load())
  }

  async load() {
    try {
      const res = await this.fetchImpl(this.upstream, { signal: AbortSignal.timeout(4000) })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const parsed = latestSchema.parse(await res.json())
      this.doc = parsed
      this.fetchedAt = Date.now()
      this.lastError = null
    } catch (error) {
      this.lastError = error.message
      this.logger.warn('[latest-json] refresh failed:', error.message)
    }
  }

  start() {
    if (!this.enabled) return Promise.resolve()
    this.timer = setInterval(() => void this.refresh(), this.refreshMs)
    this.timer.unref()
    return this.refresh()
  }

  stop() {
    clearInterval(this.timer)
  }

  fresh() {
    return Boolean(this.doc && Date.now() - this.fetchedAt <= this.maxStaleMs)
  }

  childUrl() {
    return this.enabled && this.localUrl
  }

  status() {
    return {
      enabled: this.enabled,
      cached: this.fresh(),
      latestVersion: this.doc ? this.doc.version : null,
      killSwitch: this.doc ? this.doc.killSwitch : null,
      fetchedAt: this.fetchedAt ? new Date(this.fetchedAt).toISOString() : null,
      lastError: this.lastError,
    }
  }

  handler() {
    return async (req, res) => {
      const address = req.socket.remoteAddress || ''
      const loopback = address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1'
      if (!loopback) return res.status(404).end()
      if (!this.fresh()) await this.pending
      if (!this.fresh()) return res.status(503).end()
      res.set('Cache-Control', 'no-store').json(this.doc)
    }
  }
}

module.exports = { LatestJsonCache }
