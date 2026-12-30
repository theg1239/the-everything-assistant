import type { CSSProperties } from 'react'
import tower from './campus-tower.module.css'
import styles from './buildings.module.css'

export type Building = {
  name: string
  /** Drawing width. Every building stands on y = 300 at the same scale. */
  width: number
  mass: string
  line: string
  window?: string
  glass?: string
  /** Rooms with somebody in, in the order their lights come on. */
  lit: string[]
}

const box = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
const grid = (columns: number[], rows: number[], w: number, h: number) =>
  rows.flatMap(y => columns.map(x => box(x, y, w, h)))
/** Splits windows into dark ones and the ones that light up. */
const rooms = (all: string[], lit: number[]) => ({
  window: all.filter((_, i) => !lit.includes(i)).join(''),
  lit: lit.map(i => all[i]!),
})

/** The library: its front is a shelf, and every window is the spine of a book. */
const spines = [18, 14, 22, 16, 12, 20, 15, 24, 13, 17, 21, 14].reduce<
  { x: number; w: number; top: number }[]
>((all, w, i) => {
  const last = all.at(-1)
  return [
    ...all,
    { x: last ? last.x + last.w + 3 : 44, w, top: 168 + [0, 14, 4, 22, 9, 2, 18][i % 7]! },
  ]
}, [])
const shelf = spines.map(s => box(s.x, s.top, s.w, 104 - (s.top - 168)))

export const library: Building = {
  name: 'past papers',
  width: 330,
  mass: box(28, 150, 274, 150) + 'M14 150H316V136H14Z' + 'M52 136L165 92L278 136Z',
  line:
    'M28 278H302M20 289H310' +
    'M86 130L165 100L244 130Z' +
    spines.map(s => `M${s.x} ${s.top + 12}h${s.w}M${s.x} ${s.top + 17}h${s.w}`).join(''),
  ...rooms(shelf, [2, 7, 4, 10]),
}

/** The mess: a long barrel roof, arched windows and something on the stove. */
const arches = range(6).map(i => {
  const x = 42 + i * 48
  return `M${x} 270V226a14 14 0 0 1 28 0V270Z`
})
export const mess: Building = {
  name: 'mess menu',
  width: 360,
  mass: 'M22 300V196Q180 118 338 196V300Z' + box(268, 122, 24, 50),
  line:
    'M14 200Q180 116 346 200M22 282H338M262 122h36' +
    range(7)
      .map(i => {
        const x = 54 + i * 42
        const t = (x - 22) / 316
        return `M${x} ${(196 - 156 * t * (1 - t)).toFixed(1)}v14`
      })
      .join('') +
    'M22 208Q180 132 338 208',
  ...rooms(arches, [1, 4, 2]),
}

/** The teaching block: the tall one with the glass stair up the middle. */
const blockRows = range(8).map(i => 62 + i * 27)
export const block: Building = {
  name: 'syllabi',
  width: 250,
  mass: box(22, 46, 206, 254) + 'M12 46H238V36H12Z' + 'M96 300V34L125 14L154 34V300Z',
  glass: 'M104 300V40L125 25L146 40V300Z',
  line:
    blockRows.map(y => `M22 ${y + 21}H96M154 ${y + 21}H228M104 ${y + 21}H146`).join('') +
    'M125 25V300',
  ...rooms(grid([32, 54, 76, 164, 186, 208], blockRows, 12, 13), [3, 14, 8, 29, 24, 37]),
}

/** The staff rooms: three open corridors of doors and a stair down the side. */
const corridor = [128, 184, 240]
export const faculty: Building = {
  name: 'faculty',
  width: 320,
  mass:
    box(20, 112, 216, 188) + box(236, 98, 62, 202) + 'M10 112H236V102H10Z' + 'M228 98H306V88H228Z',
  line:
    corridor.map(y => `M20 ${y + 44}H236M20 ${y + 31}H236`).join('') +
    corridor
      .map(y =>
        range(18)
          .map(i => `M${26 + i * 12} ${y + 31}V${y + 44}`)
          .join('')
      )
      .join('') +
    'M244 296L290 268L244 240L290 212L244 184L290 156L244 128' +
    'M244 289L290 261M290 261L244 233M244 233L290 205M290 205L244 177M244 177L290 149M290 149L244 121',
  ...rooms(
    grid(
      range(5).map(i => 34 + i * 41),
      corridor,
      20,
      31
    ),
    [6, 1, 12, 9]
  ),
}

/** The placement office: a glass slab with a cut roof. */
const mullions = range(6).map(i => 52 + i * 28)
export const office: Building = {
  name: 'placements',
  width: 240,
  mass: 'M24 300V96L216 52V300Z',
  glass: 'M34 262V104L206 65V262Z',
  line:
    mullions.map(x => `M${x} ${(96 - ((x - 24) * 44) / 192).toFixed(1)}V262`).join('') +
    range(5)
      .map(i => `M34 ${126 + i * 30}H206`)
      .join('') +
    'M88 300V274H152V300M78 274H162M120 274V300M216 52V34',
  lit: [box(80, 156, 28, 30), box(164, 126, 28, 30), box(136, 216, 28, 30), box(52, 216, 28, 30)],
}

export function Tree({ x, size = 1 }: { x: number; size?: number }) {
  return (
    <path
      className={tower.mass}
      d={`M${x} 300V${300 - 26 * size}m0 0a${19 * size} ${23 * size} 0 1 1 .1 0Z`}
    />
  )
}

/** A room at night: the desk by the window is the study hub. */
export const room: Building = {
  name: 'study hub',
  width: 340,
  mass: 'M20 300V74H320V300Z' + 'M8 74H332V60H8Z' + box(62, 104, 216, 150),
  line:
    'M170 104V254M62 104h216M52 262H288M62 226H278' +
    'M206 226v-34l22-26M196 226h24M100 226v-40h50v40M108 194h34M108 202h26M108 210h30' +
    'M20 282H320',
  lit: [
    'M212 176L230 154L250 172L236 184Z',
    box(236, 212, 34, 7) + box(240, 205, 28, 7) + box(234, 219, 38, 7),
    box(103, 189, 44, 34),
  ],
}

/** The gate is shut and the lamps are on. */
const bars = range(13).map(i => 112 + i * 15)
export const gate: Building = {
  name: 'gate',
  width: 400,
  mass:
    box(60, 120, 42, 180) +
    box(298, 120, 42, 180) +
    'M52 120H110V108H52Z' +
    'M290 120H348V108H290Z' +
    'M0 300V220H60V300Z' +
    'M340 300V220H400V300Z' +
    box(178, 206, 44, 36),
  line:
    bars.map(x => `M${x} 292V${(150 + Math.abs(200 - x) * 0.32).toFixed(1)}`).join('') +
    'M102 184Q200 116 298 184M102 280H298M102 262H298' +
    'M187 206v-10a13 13 0 0 1 26 0v10M200 220v9' +
    'M0 234H60M340 234H400M60 150h42M60 180h42M60 210h42M60 240h42M60 270h42M298 150h42M298 180h42M298 210h42M298 240h42M298 270h42',
  lit: ['M70 108V88L81 76L92 88V108Z', 'M308 108V88L319 76L330 88V108Z', box(194, 218, 12, 12)],
}

export const order = (n: number) => ({ '--n': n }) as CSSProperties

/** One building, standing on y = 300. */
export function Drawing({ of, first = 0 }: { of: Building; first?: number }) {
  return (
    <>
      <path className={tower.mass} d={of.mass} />
      {of.glass && <path className={tower.glass} d={of.glass} />}
      <path d={of.line} />
      {of.window && <path className={tower.window} d={of.window} />}
      {of.lit.map((d, i) => (
        <path key={i} className={styles.room} d={d} style={order(first + i * 3)} />
      ))}
      {of === mess && (
        <g className={styles.steam}>
          <path d="M275 112c-9-10 9-17 0-28s8-17 1-27" />
          <path d="M286 112c-8-9 8-15 0-25s7-14 1-22" />
        </g>
      )}
    </>
  )
}

const facades: Record<string, Building> = Object.fromEntries(
  [library, mess, block, faculty, office].map(building => [building.name, building])
)
/** The building a sheet was opened from, standing on the line under its title. */
export function Facade({ name }: { name: string }) {
  const of = facades[name]
  if (!of) return null
  return (
    <svg className={`${tower.tower} ${styles.facade}`} viewBox={`0 0 ${of.width} 300`} aria-hidden>
      <Drawing of={of} />
    </svg>
  )
}
