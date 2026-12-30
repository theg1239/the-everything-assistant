/** The sun's path between leaving and coming back, with a moon for each night away. */
const WIDTH = 400
const HEIGHT = 128
const EDGE = 20
const HORIZON = 80
const HOUR = 3_600_000

const sun = (hour: number) => -Math.cos((hour / 24) * 2 * Math.PI)
const height = (hour: number) => {
  const up = sun(hour)
  // Tall days and shallow nights, without a corner where they meet.
  return HORIZON - up * (38 + 7 * up)
}
const scatter = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453
  return v - Math.floor(v)
}

export function RequestSky({ from, to }: { from: string; to: string }) {
  // Both ends are campus local time, so reading them as UTC keeps the clock hours.
  const start = Date.parse(from + 'Z') / HOUR
  const end = Date.parse(to + 'Z') / HOUR
  if (!(end > start)) return null
  const scale = (WIDTH - 2 * EDGE) / (end - start)
  const x = (hour: number) => EDGE + (hour - start) * scale
  const hourAt = (px: number) => start + (px - EDGE) / scale
  const path = (a: number, b: number) => {
    const steps = Math.max(24, Math.ceil(((b - a) / (WIDTH / 24)) * 24))
    return Array.from({ length: steps + 1 }, (_, i) => {
      const px = a + ((b - a) * i) / steps
      return (i ? 'L' : 'M') + px.toFixed(1) + ' ' + height(hourAt(px)).toFixed(1)
    }).join('')
  }
  const days = Math.min(60, Math.ceil((end - start) / 24) + 2)
  const midnight = Math.floor(start / 24) * 24
  const noons = Array.from({ length: days }, (_, i) => midnight + i * 24 + 12).filter(
    h => Math.min(h - start, end - h) * scale > 14
  )
  // Each night runs from six to six. Its moon sits over the part that is spent away.
  const nights = Array.from({ length: days + 1 }, (_, i) => midnight - 6 + i * 24).flatMap(dusk => {
    const a = Math.max(dusk, start)
    const b = Math.min(dusk + 12, end)
    return b > a ? [{ x: x((a + b) / 2), width: (b - a) * scale }] : []
  })
  const size = Math.min(1, (24 * scale) / 60)
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="block w-full text-primary"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      aria-hidden
    >
      {Array.from({ length: 70 }, (_, i) => {
        const px = scatter(i + 1) * WIDTH
        const dark = -sun(hourAt(px))
        if (dark < 0.05) return null
        return (
          <circle
            key={i}
            cx={px.toFixed(1)}
            cy={(6 + scatter(i + 200) * 64).toFixed(1)}
            r={i % 5 ? 0.7 : 1.1}
            className="fill-foreground"
            stroke="none"
            opacity={Math.min(0.75, dark * (0.3 + scatter(i + 400) * 0.7)).toFixed(2)}
          />
        )
      })}
      <path d={`M0 ${HORIZON}H${WIDTH}`} strokeOpacity={0.25} />
      <path
        d={path(0, EDGE) + path(WIDTH - EDGE, WIDTH)}
        strokeOpacity={0.25}
        strokeDasharray="1 5"
      />
      <path d={path(EDGE, WIDTH - EDGE)} strokeWidth={1.75} />
      {size > 0.3 &&
        noons.map(noon => (
          <g key={noon} transform={`translate(${x(noon).toFixed(1)} ${height(noon)})`}>
            <circle r={9 * size} className="fill-well" strokeWidth={1.5} />
            <circle r={9 * size} className="fill-primary" fillOpacity={0.25} stroke="none" />
          </g>
        ))}
      {size > 0.3 &&
        nights.map(
          night =>
            night.width > 22 * size && (
              <path
                key={night.x}
                transform={`translate(${night.x.toFixed(1)} 36) scale(${size.toFixed(2)})`}
                d="M9 .8A9 9 0 1 1-.8-9 7 7 0 0 0 9 .8z"
                fill="currentColor"
                fillOpacity={0.25}
                strokeWidth={1.5}
                strokeLinejoin="round"
              />
            )
        )}
      {[EDGE, WIDTH - EDGE].map((px, i) => {
        const y = height(hourAt(px))
        return (
          <g key={i}>
            <path d={`M${px} ${(y + 8).toFixed(1)}V${HEIGHT}`} strokeOpacity={0.35} />
            <circle
              cx={px}
              cy={y.toFixed(1)}
              r={4}
              className="fill-primary stroke-well"
              strokeWidth={2.5}
            />
          </g>
        )
      })}
    </svg>
  )
}
