export const READY_FOR = 45_000
let asked = 0

export function getReady() {
  if (Date.now() - asked < READY_FOR) return
  asked = Date.now()
  void fetch('/api/chat', { cache: 'no-store' }).catch(() => {})
}
