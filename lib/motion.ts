const EASE = 'cubic-bezier(.2,.8,.25,1)'

/** Where the last pointer click landed. Keyboard clicks have no place, so their layers open still. */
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

/** Grows a layer out of the point that opened it. Use as a ref. */
export function approach(node: HTMLElement | null) {
  if (!node || !pressed || still()) return
  const box = node.getBoundingClientRect()
  const shift = new DOMMatrix(getComputedStyle(node).transform)
  node.style.transformOrigin = `${pressed.x - box.left + shift.m41}px ${pressed.y - box.top + shift.m42}px`
  // `scale` leaves a layer's own centring transform alone.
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

/** Moves a node from where something else was to where it is now. */
export function glide(node: Element | null, from: DOMRect | null, duration = 180) {
  if (!node || !from || still()) return
  const to = node.getBoundingClientRect()
  const x = from.left + from.width / 2 - (to.left + to.width / 2)
  const y = from.top - to.top
  if (Math.abs(x) < 1 && Math.abs(y) < 1) return
  node.animate([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration, easing: EASE })
}

/** Swaps the theme in a circle that opens from the button. */
export function revealTheme(event: { clientX: number; clientY: number }, change: () => void) {
  if (!document.startViewTransition || still()) return change()
  const { clientX: x, clientY: y } = event
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  document.documentElement.dataset.theming = ''
  const reveal = document.startViewTransition(async () => {
    change()
    // next-themes writes the class in an effect.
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
