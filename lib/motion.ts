const EASE = 'cubic-bezier(.2,.8,.25,1)'

let pressed: { x: number; y: number } | null = null
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    event => {
      pressed = event.detail ? { x: event.clientX, y: event.clientY } : null
    },
    true
  )
}

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

export function approach(node: HTMLElement | null) {
  if (!node || !pressed || still()) return
  const box = node.getBoundingClientRect()
  const shift = new DOMMatrix(getComputedStyle(node).transform)
  node.style.transformOrigin = `${pressed.x - box.left + shift.m41}px ${pressed.y - box.top + shift.m42}px`
  node.animate(
    [
      { opacity: 0, scale: 0.92 },
      { opacity: 1, scale: 1 },
    ],
    {
      duration: 220,
      easing: EASE,
    }
  )
}

export function glide(node: Element | null, from: DOMRect | null, duration = 180) {
  if (!node || !from || still()) return
  const to = node.getBoundingClientRect()
  const x = from.left + from.width / 2 - (to.left + to.width / 2)
  const y = from.top - to.top
  if (Math.abs(x) < 1 && Math.abs(y) < 1) return
  node.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration, easing: EASE })
}

export function revealTheme(event: { clientX: number; clientY: number }, change: () => void) {
  if (!document.startViewTransition || still()) return change()
  const { clientX: x, clientY: y } = event
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  document.documentElement.dataset.theming = ''
  const reveal = document.startViewTransition(async () => {
    change()
    await new Promise(done => setTimeout(done, 40))
  })
  reveal.ready
    .then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 420, easing: EASE, pseudoElement: '::view-transition-new(root)' }
      )
    )
    .catch(() => {})
  void reveal.finished.finally(() => delete document.documentElement.dataset.theming)
}
