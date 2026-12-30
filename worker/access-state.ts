import { DurableObject } from 'cloudflare:workers'
import {
  AccessSubject,
  type AccessClient,
  type SubjectRow,
  type RateLimit,
  type UserRateLimitConfig,
} from '../lib/access-state'
import type { SessionMfaVerification } from '../lib/mfa-state'

export class AccessState extends DurableObject implements AccessClient {
  #subject = new AccessSubject({
    read: () => this.ctx.storage.kv.get<SubjectRow>('subject'),
    write: async row => {
      const storage = this.ctx.storage
      if (!row) return storage.deleteAll()
      const first = !storage.kv.get('subject')
      storage.kv.put('subject', row)
      // A busy subject extends its lifetime on each write. Move the alarm only when it fires.
      if (first) await storage.setAlarm(row.expiresAt)
    },
  })

  async alarm() {
    const storage = this.ctx.storage
    const row = storage.kv.get<SubjectRow>('subject')
    if (row && row.expiresAt > Date.now()) await storage.setAlarm(row.expiresAt)
    else await storage.deleteAll()
  }

  consumeChat(config: UserRateLimitConfig) {
    return this.#subject.consumeChat(config)
  }

  usage(config: UserRateLimitConfig) {
    return this.#subject.usage(config)
  }

  resetChat() {
    return this.#subject.resetChat()
  }

  increment(ttlSeconds: number, max: number) {
    return this.#subject.increment(ttlSeconds, max)
  }

  decrement(resetAt: number) {
    return this.#subject.decrement(resetAt)
  }

  getCounter() {
    return this.#subject.getCounter()
  }

  consumeWindow(limit: RateLimit, amount = 1) {
    return this.#subject.consumeWindow(limit, amount)
  }

  resetWindow() {
    return this.#subject.resetWindow()
  }

  claimStep(step: number) {
    return this.#subject.claimStep(step)
  }

  reserveEmail(id: string) {
    return this.#subject.reserveEmail(id)
  }

  finishEmail(id: string, hash: string | null) {
    return this.#subject.finishEmail(id, hash)
  }

  takeEmail(hash: string) {
    return this.#subject.takeEmail(hash)
  }

  readSession() {
    return this.#subject.readSession()
  }

  verifySession(verification: SessionMfaVerification, expiresAt: number) {
    return this.#subject.verifySession(verification, expiresAt)
  }

  clearSession() {
    return this.#subject.clearSession()
  }

  putChallenge(value: { userId: string; challenge: string }) {
    return this.#subject.putChallenge(value)
  }

  takeChallenge(userId: string) {
    return this.#subject.takeChallenge(userId)
  }
}
