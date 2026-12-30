import type { CSSProperties } from 'react'
import tower from './campus-tower.module.css'
import styles from './buildings.module.css'

export type Tint = 'violet' | 'indigo' | 'slate' | 'mauve' | 'rose' | 'teal'

export type Building = {
  name: string
  width: number
  tint: Tint
  mass: string
  roof?: string
  trim?: string
  side?: string
  line: string
  window?: string
  glass?: string
  lit: string[]
  floors?: string[][]
}

const DX = 0.72
const DY = -0.28

const n = (v: number) => +v.toFixed(1)
const box = (x: number, y: number, w: number, h: number) =>
  `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`
const range = (count: number) => Array.from({ length: count }, (_, i) => i)
const grid = (columns: number[], rows: number[], w: number, h: number) =>
  rows.flatMap(y => columns.map(x => box(x, y, w, h)))
const seg = (...pts: [number, number][]) => 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')
const poly = (...pts: [number, number][]) => seg(...pts) + 'Z'

const sideBox = (x: number, y: number, d: number, h: number) =>
  poly([x, y], [x + d * DX, y + d * DY], [x + d * DX, y + h + d * DY], [x, y + h])

const topBox = (x: number, y: number, w: number, d: number) =>
  poly([x, y], [x + d * DX, y + d * DY], [x + w + d * DX, y + d * DY], [x + w, y])

const sideWin = (x: number, y: number, o: number, dw: number, h: number) =>
  poly(
    [x + o * DX, y + o * DY],
    [x + (o + dw) * DX, y + (o + dw) * DY],
    [x + (o + dw) * DX, y + h + (o + dw) * DY],
    [x + o * DX, y + h + o * DY]
  )

const rooms = (all: string[], lit: number[]) => ({
  window: all.filter((_, i) => !lit.includes(i)).join(''),
  lit: lit.map(i => all[i]!),
})

const sjtRows = range(7).map(r => 98 + r * 23)
const sjtCols = [26, 45, 72, 91, 120, 139, 169, 194, 224, 243, 272, 291, 318, 337]
const sjtFloors: string[][] = sjtRows.map((y, r) =>
  sjtCols.filter((_, c) => !(r < 2 && (c < 2 || c >= 12))).map(x => box(x, y, 13, 12))
)
const sjtAll = sjtFloors.flat()
const sjtLitIdx = [5, 14, 24, 39, 51, 64, 77, 84]
const sjtSideDepth = 56
const sjtSideWins = sjtRows.flatMap(y => [8, 22, 36].map(o => sideWin(362, y, o, 9, 12)))
const sjtPergola = (x: number, y: number, w: number, count: number) =>
  box(x, y, w, 5) +
  `M${n(x)} ${n(y + 13)}H${n(x + w)}` +
  range(count)
    .map(i => {
      const lx = x + 5 + (i * (w - 10)) / (count - 1)
      return `M${n(lx)} ${n(y + 5)}v8`
    })
    .join('')

export const sjt: Building = {
  name: 'syllabi',
  width: 416,
  tint: 'violet',
  mass:
    box(18, 86, 344, 214) + box(110, 74, 160, 12) + box(314, 62, 46, 24) + box(130, 256, 120, 15),
  roof: topBox(18, 86, 344, sjtSideDepth) + topBox(110, 74, 160, 20) + topBox(314, 62, 46, 22),
  trim:
    'M114 256V116h152v140h-20V132H134v124Z' + topBox(130, 256, 120, 18) + topBox(96, 56, 188, 12),
  side:
    sideBox(362, 86, sjtSideDepth, 214) +
    sideBox(360, 62, 22, 24) +
    box(22, 86, 44, 52) +
    box(314, 86, 44, 52) +
    'M158 256V138h64v118h-12V148h-40v108Z' +
    box(138, 271, 104, 29) +
    sideBox(250, 256, 18, 15),
  line:
    sjtPergola(96, 56, 188, 18) +
    sjtPergola(6, 72, 68, 7) +
    sjtPergola(306, 72, 68, 7) +
    'M22 86V138M44 86V138M336 86V138M358 86V138' +
    sjtRows
      .map(
        y =>
          `M18 ${y + 17}H362` +
          seg([362, y + 17], [362 + sjtSideDepth * DX, y + 17 + sjtSideDepth * DY])
      )
      .join('') +
    sjtRows
      .flatMap((y, r) =>
        sjtCols.filter((_, c) => !(r < 2 && (c < 2 || c >= 12))).map(x => `M${n(x + 6.5)} ${y}v12`)
      )
      .join('') +
    'M66 86V300M112 74V300M268 74V300M314 86V300' +
    'M142 271V300M164 271V300M216 271V300M238 271V300' +
    'M18 264H130M250 264H362' +
    'M344 62V34M352 62V42',
  ...rooms(sjtAll, sjtLitIdx),
  window:
    sjtAll.filter((_, i) => !sjtLitIdx.includes(i)).join('') +
    sjtSideWins.join('') +
    grid([30, 50, 78, 98, 278, 298, 322, 342], [274], 12, 16).join(''),
  floors: sjtFloors,
}

const mbRows = [204, 236, 268]
const mbLeftCols = [22, 38, 54, 70, 88, 106, 122, 138]
const mbRightCols = [292, 308, 324, 342, 360, 376, 392, 408]
const mbCols = [...mbLeftCols, ...mbRightCols]
const mbFloors: string[][] = mbRows.map(y => mbCols.map(x => box(x, y, 12, 16)))
const mbAll = mbFloors.flat()
const mbLitIdx = [3, 11, 18, 25, 34, 41, 45]
const mbSideDepth = 44
const mbSideWins = mbRows.flatMap(y => [8, 21, 34].map(o => sideWin(428, y, o, 8, 16)))
const archBay = (x: number, top: number, w: number, bottom: number) =>
  `M${x} ${bottom}V${top + w / 2}a${w / 2} ${w / 2} 0 0 1 ${w} 0V${bottom}Z`

export const mb: Building = {
  name: 'placements',
  width: 472,
  tint: 'mauve',
  mass:
    box(14, 192, 414, 108) +
    'M82 192v-9a14 8 0 0 1 28 0v9Z' +
    'M334 192v-9a14 8 0 0 1 28 0v9Z' +
    'M162 300V140h18v-7h18l24-10l24 10h18v7h18v160Z' +
    box(200, 108, 44, 20) +
    'M148 252h148v16c-44-7-104-7-148 0Z',
  roof:
    topBox(14, 192, 148, mbSideDepth) +
    topBox(282, 192, 146, mbSideDepth) +
    topBox(200, 108, 44, 16),
  trim: topBox(148, 252, 148, 16),
  side:
    sideBox(428, 192, mbSideDepth, 108) +
    sideBox(282, 140, 20, 52) +
    sideBox(244, 108, 16, 20) +
    sideBox(296, 252, 16, 16) +
    box(164, 265, 116, 35),
  glass: archBay(172, 154, 22, 250) + archBay(204, 144, 36, 250) + archBay(250, 154, 22, 250),
  line:
    mbRows
      .map(
        y =>
          `M14 ${y + 22}H162M282 ${y + 22}H428` +
          seg([428, y + 22], [428 + mbSideDepth * DX, y + 22 + mbSideDepth * DY])
      )
      .join('') +
    [35, 51, 67, 83, 103, 119, 135, 153, 289, 305, 321, 337, 357, 373, 389, 405]
      .map(x => `M${x} 192V300`)
      .join('') +
    [176, 198, 220, 240].map(y => `M172 ${y}h22M204 ${y}h36M250 ${y}h22`).join('') +
    'M222 144V250M183 154V250M261 154V250' +
    'M162 266V300M170 266V300M198 262V300M246 262V300M274 266V300M282 266V300' +
    'M222 108V82',
  ...rooms(mbAll, mbLitIdx),
  window:
    mbAll.filter((_, i) => !mbLitIdx.includes(i)).join('') +
    mbSideWins.join('') +
    box(208, 114, 10, 9) +
    box(226, 114, 10, 9),
  floors: mbFloors,
}

const libRows = [126, 172, 218]
const libSideDepth = 56
const libLitBays = [
  box(74, 128, 44, 30),
  box(164, 128, 44, 30),
  box(119, 174, 44, 30),
  box(274, 174, 24, 26),
  box(52, 220, 44, 30),
  box(142, 220, 44, 30),
]
const libSlits = libRows.flatMap(y => [234, 244, 254].map(x => box(x, y + 4, 6, 26)))
const libLeftSlits = libRows.flatMap(y => [28, 37].map(x => box(x, y + 6, 5, 22)))

export const library: Building = {
  name: 'past papers',
  width: 364,
  tint: 'indigo',
  mass:
    box(14, 110, 292, 190) +
    box(44, 114, 184, 144) +
    box(34, 264, 126, 12) +
    box(178, 276, 128, 24),
  roof: topBox(14, 110, 292, libSideDepth),
  trim: topBox(34, 264, 126, 16),
  side:
    sideBox(306, 110, libSideDepth, 190) +
    box(224, 114, 5, 144) +
    box(44, 276, 106, 24) +
    sideBox(160, 264, 16, 12),
  glass:
    libRows.map(y => box(50, y, 174, 34)).join('') +
    box(14, 124, 11, 146) +
    box(270, 120, 36, 160) +
    sideBox(306, 120, 22, 160),
  line:
    libRows.map(y => `M44 ${y + 38}H228`).join('') +
    range(9)
      .map(
        i =>
          `M${n(50 + i * 21.75)} 126V160M${n(50 + i * 21.75)} 172V206M${n(50 + i * 21.75)} 218V252`
      )
      .join('') +
    libRows.map(y => `M50 ${y + 18}H224`).join('') +
    [146, 174, 202, 230, 256]
      .map(y => `M270 ${y}H306` + seg([306, y], [306 + 22 * DX, y + 22 * DY]))
      .join('') +
    'M288 120V280' +
    [166, 212, 258]
      .map(y => seg([306, y], [306 + libSideDepth * DX, y + libSideDepth * DY]))
      .join('') +
    'M46 276V300M148 276V300M234 282v18h14v-18Z',
  lit: libLitBays,
  window:
    libSlits.join('') +
    libLeftSlits.join('') +
    [126, 172, 218].flatMap(y => [28, 40].map(o => sideWin(306, y + 6, o, 9, 22))).join(''),
}

const smvFront = { x: 58, w: 268, top: 154, foot: 288 }
const smvTurn = { w: 50, rise: 17 }
const smvFloor = (row: number) => 168 + row * 30
const smvBays = [
  [1, 1, 2],
  [2, 2, 2],
  [2, 2, 2],
  [2, 1, 1],
]
const smvLayout = (() => {
  let x = smvFront.x + 9
  return smvBays.map(bay => {
    const from = x
    const windows = bay.flatMap(count => {
      const at = range(count).map(k => x + k * 9.5)
      x += count * 9.5 + 5
      return at
    })
    x += 3.4
    return { from: from - 2.5, to: x - 5.9, windows }
  })
})()
const smvPorch = { x: 139, w: 106, y: 238, h: 14 }
const smvBehindPorch = (x: number, row: number) =>
  row > 1 && x > smvPorch.x - 9 && x < smvPorch.x + smvPorch.w
const smvWins = range(4).flatMap(row =>
  smvLayout.flatMap(({ windows }) =>
    windows.filter(x => !smvBehindPorch(x, row)).map(x => box(x, smvFloor(row) + 7, 8, 13))
  )
)
const smvPanel = (way: -1 | 1, from: number, to: number, y: number, h: number) => {
  const edge = way > 0 ? smvFront.x + smvFront.w : smvFront.x
  const at = (t: number): [number, number] => [edge + way * t * smvTurn.w, y - t * smvTurn.rise]
  const [a, b] = [at(from), at(to)]
  return poly(a, b, [b[0], b[1] + h], [a[0], a[1] + h])
}
const smvTurned = (way: -1 | 1) =>
  range(4).flatMap(row =>
    [0.1, 0.38, 0.66].flatMap(t =>
      [0, 0.12].map(gap => smvPanel(way, t + gap, t + gap + 0.09, smvFloor(row) + 7, 13))
    )
  )
const smvRoof = (inset: number) => {
  const left = smvFront.x + inset
  const right = smvFront.x + smvFront.w - inset
  const turn = smvTurn.w * (1 - inset / 90)
  const near = smvFront.top - inset * 0.17
  const far = smvFront.top - 2 * smvTurn.rise + inset * 0.17
  const middle = (near + far) / 2
  return poly(
    [left, near],
    [left - turn, middle],
    [left, far],
    [right, far],
    [right + turn, middle],
    [right, near]
  )
}

const smvRooms = rooms(smvWins, [3, 9, 16, 24, 31, 38, 45, 53])

export const smv: Building = {
  name: 'faculty',
  width: 384,
  tint: 'slate',
  mass:
    box(smvFront.x, smvFront.top, smvFront.w, 146) +
    smvPanel(-1, 0, 1, smvFront.top, 146) +
    box(smvPorch.x, smvPorch.y, smvPorch.w, smvPorch.h),
  roof: smvRoof(0),
  trim:
    box(smvFront.x, smvFront.top, smvFront.w, 11) + topBox(smvPorch.x, smvPorch.y, smvPorch.w, 20),
  side:
    smvPanel(1, 0, 1, smvFront.top, 146) +
    box(smvPorch.x + 8, smvPorch.y + smvPorch.h, smvPorch.w - 16, 48),
  glass: smvRoof(46) + box(172, 262, 40, 26),
  line:
    [smvFront.top + 11, smvFront.foot]
      .map(y =>
        seg(
          [smvFront.x - smvTurn.w, y - smvTurn.rise],
          [smvFront.x, y],
          [smvFront.x + smvFront.w, y],
          [smvFront.x + smvFront.w + smvTurn.w, y - smvTurn.rise]
        )
      )
      .join('') +
    range(4)
      .flatMap(row =>
        smvLayout
          .filter(({ from, to }) => row < 2 || to < smvPorch.x || from > smvPorch.x + smvPorch.w)
          .map(
            ({ from, to }) =>
              box(from, smvFloor(row) + 4, to - from, 22) +
              `M${n(from)} ${smvFloor(row) + 21.5}H${n(to)}`
          )
      )
      .join('') +
    [147, 229].map(x => box(x, 252, 8, 48)).join('') +
    'M162 252V290M167 252V290M217 252V290M222 252V290' +
    [176, 184, 192, 200, 208].map(x => `M${x} 252L${n(192 + (x - 192) * 0.72)} 259`).join('') +
    'M155 290H229M182 262V288M192 262V288M202 262V288',
  lit: smvRooms.lit,
  window: smvRooms.window + [...smvTurned(-1), ...smvTurned(1)].join(''),
}

const dcDepth = 52

export const canteen: Building = {
  name: 'mess menu',
  width: 280,
  tint: 'rose',
  mass:
    box(24, 230, 198, 70) +
    box(156, 280, 38, 20) +
    poly([8, 228], [52, 190], [192, 190], [236, 228]),
  roof: box(196, 182, 14, 8) + sideBox(210, 182, 10, 8),
  side:
    poly(
      [192, 190],
      [236, 228],
      [236 + dcDepth * DX, 228 + dcDepth * DY],
      [192 + dcDepth * 0.55 * DX, 190 + dcDepth * 0.55 * DY]
    ) +
    sideBox(222, 228, dcDepth * 0.85, 72) +
    box(128, 270, 28, 30),
  glass: box(28, 232, 190, 38) + sideWin(222, 232, 6, 30, 38),
  line:
    [198, 206, 214, 222]
      .map(y => {
        const inset = ((228 - y) / 38) * 44
        return `M${n(8 + inset)} ${y}H${n(236 - inset)}`
      })
      .join('') +
    'M52 190L24 228M192 190L220 228' +
    'M8 228H236M14 232H228' +
    range(12)
      .map(i => `M${18 + i * 19} 228v5`)
      .join('') +
    range(6)
      .map(i => `M${26 + i * 38} 232V270`)
      .join('') +
    'M24 270H128M156 270H222M24 261H128M156 261H222M24 284H128M194 284H222' +
    'M128 278h28M128 286h28M128 294h28' +
    [46, 84, 122, 160, 198].map(x => `M${x} 232v11m-5 0h10`).join(''),
  lit: [box(68, 244, 30, 17), box(144, 244, 30, 17), box(182, 244, 28, 17)],
  window: box(30, 244, 30, 17) + box(106, 244, 30, 17),
}

const prpRows = [100, 122, 144, 166, 188, 210, 232, 254]
const prpWins = [
  ...prpRows.slice(1, 7).map(y => box(28, y, 52, 11)),
  ...prpRows
    .slice(0, 7)
    .filter((_, i) => i !== 3 && i !== 4)
    .map(y => box(96, y, 48, 11)),
  ...prpRows
    .slice(0, 7)
    .filter((_, i) => i !== 3 && i !== 4)
    .map(y => box(228, y, 48, 11)),
  ...prpRows.slice(1, 7).map(y => box(292, y, 52, 11)),
]
const prpLitIdx = [2, 7, 11, 15, 19]
const prpDepth = 46

export const prp: Building = {
  name: 'research park',
  width: 392,
  tint: 'indigo',
  mass:
    poly([18, 98], [88, 108], [88, 300], [18, 300]) +
    box(88, 86, 62, 214) +
    box(150, 124, 72, 176) +
    box(222, 86, 62, 214) +
    poly([284, 108], [354, 98], [354, 300], [284, 300]) +
    box(134, 240, 104, 10),
  roof:
    poly([18, 98], [34, 92], [104, 102], [88, 108]) +
    topBox(88, 86, 62, 22) +
    topBox(222, 86, 62, 22) +
    poly([284, 108], [317, 95], [387, 85], [354, 98]),
  trim: topBox(134, 240, 104, 16),
  side:
    sideBox(354, 98, prpDepth, 202) +
    sideBox(284, 86, 20, 22) +
    box(96, 164, 48, 42) +
    box(228, 164, 48, 42) +
    box(164, 176, 44, 64) +
    box(144, 250, 84, 50),
  glass: 'M186 134a14 14 0 1 0 .1 0Z',
  line:
    'M186 136a12 12 0 1 0 .1 0ZM186 148v-8M186 148l6 4' +
    prpRows
      .slice(1)
      .map(y => `M18 ${y + 15}H88M88 ${y + 15}H150M222 ${y + 15}H284M284 ${y + 15}H354`)
      .join('') +
    [188, 206, 224].map(y => `M164 ${y}H208`).join('') +
    prpRows
      .slice(1, 7)
      .flatMap(y => [41, 54, 67, 305, 318, 331].map(x => `M${x} ${y}v11`))
      .join('') +
    'M96 196H144M96 201H144M228 196H276M228 201H276' +
    'M142 250V300M158 250V300M186 250V300M214 250V300M230 250V300' +
    prpRows
      .slice(1, 7)
      .map(y => seg([354, y + 15], [354 + prpDepth * DX, y + 15 + prpDepth * DY]))
      .join(''),
  ...rooms(prpWins, prpLitIdx),
  window:
    prpWins.filter((_, i) => !prpLitIdx.includes(i)).join('') +
    prpRows
      .slice(2, 7)
      .map(y => sideWin(354, y, 10, 26, 10))
      .join(''),
}

const gandhiDepth = 44
const gandhiStudios = [
  box(156, 146, 50, 26),
  box(216, 146, 50, 26),
  box(156, 196, 50, 28),
  box(216, 196, 50, 28),
  box(82, 174, 48, 28),
  box(82, 224, 48, 28),
]

export const gandhi: Building = {
  name: 'design studios',
  width: 332,
  tint: 'rose',
  mass:
    box(20, 112, 32, 188) + box(52, 160, 88, 140) + box(140, 130, 146, 170) + box(186, 114, 58, 16),
  roof:
    topBox(20, 112, 32, 16) +
    poly([52, 160], [69, 153], [140, 153], [140, 160]) +
    topBox(140, 130, 146, gandhiDepth) +
    topBox(186, 114, 58, 16),
  side:
    sideBox(286, 130, gandhiDepth, 170) +
    sideBox(52, 112, 16, 48) +
    box(148, 138, 130, 104) +
    box(60, 168, 72, 92) +
    box(148, 256, 130, 44),
  glass:
    box(156, 146, 50, 26) + box(216, 196, 50, 28) + box(82, 174, 48, 28) + box(30, 134, 12, 34),
  line:
    'M140 184H286M140 242H286M52 212H140M52 260H140' +
    'M148 175H278M148 180H278M148 232H278M148 237H278M60 205H132' +
    'M174 146v26M192 146v26M234 196v28M252 196v28M106 174v28' +
    range(5)
      .map(i => `M${62 + i * 4.5} 174v28M${222 + i * 9} 146v26M${162 + i * 9} 196v28`)
      .join('') +
    'M216 155h50M216 164h50M156 205h50M156 214h50' +
    'M70 260V300M116 260V300M162 256V300M214 256V300M266 256V300' +
    [184, 242].map(y => seg([286, y], [286 + gandhiDepth * DX, y + gandhiDepth * DY])).join(''),
  lit: [box(156, 146, 18, 26), box(234, 196, 18, 28), box(82, 174, 24, 28)],
  window: gandhiStudios.join('') + [146, 196].map(y => sideWin(286, y, 10, 24, 26)).join(''),
}

const hostelRows = range(9).map(r => 66 + r * 24)
const hostelCols = [44, 62, 86, 104, 134, 152, 174, 192]
const hostelWins = hostelRows.flatMap((y, r) =>
  hostelCols.filter((_, c) => !(r >= 6 && c >= 4)).map(x => box(x, y, 11, 14))
)
const annexWins = [212, 232, 252].flatMap(y => [138, 158, 178].map(x => box(x, y, 11, 12)))
const hostelAll = [...hostelWins, ...annexWins]
const hostelLitIdx = [3, 10, 17, 26, 33, 44, 52, 61, 66]
const hostelDepth = 54

export const hostel: Building = {
  name: 'study hub',
  width: 296,
  tint: 'slate',
  mass:
    box(30, 54, 184, 246) +
    box(52, 38, 34, 16) +
    box(144, 42, 42, 12) +
    box(126, 200, 82, 100) +
    box(164, 262, 98, 10),
  roof: topBox(30, 54, 184, hostelDepth),
  trim:
    topBox(126, 200, 82, 22) + topBox(164, 262, 98, 16) + box(82, 112, 42, 8) + box(82, 160, 42, 8),
  side:
    sideBox(214, 54, hostelDepth, 246) +
    sideBox(208, 200, 22, 62) +
    sideBox(262, 262, 16, 10) +
    box(126, 270, 82, 30) +
    box(208, 272, 48, 28),
  line:
    'M40 54V300M78 54V300M120 54V300M126 54V200M206 54V200' +
    'M82 108h42M82 156h42M126 196h82' +
    hostelRows
      .map(
        y =>
          `M30 ${y + 18}H214` +
          seg([214, y + 18], [214 + hostelDepth * DX, y + 18 + hostelDepth * DY])
      )
      .join('') +
    'M194 272V300M250 272V300' +
    'M42 54V32M38 40h8M94 54V34M90 42h8M196 54V36M192 43h8',
  ...rooms(hostelAll, hostelLitIdx),
  window:
    hostelAll.filter((_, i) => !hostelLitIdx.includes(i)).join('') +
    hostelRows.map(y => box(121, y + 2, 4, 11)).join('') +
    hostelRows.flatMap(y => [8, 24, 40].map(o => sideWin(214, y, o, 9, 14))).join(''),
}

const hfRows = [140, 170, 200, 230, 264]
const hfCols = range(10).map(i => 24 + i * 25)
const hfWins = hfRows.flatMap((y, r) =>
  hfCols.filter((_, c) => !(r === 4 && c >= 1 && c <= 3)).map(x => box(x, y, 17, 16))
)
const hfLitIdx = [4, 13, 21, 29, 36]
const hfDepth = 42

export const hostelF: Building = {
  name: 'hostel block',
  width: 320,
  tint: 'teal',
  mass:
    box(16, 128, 260, 172) +
    range(5)
      .map(i => `M${16 + i * 52} 128a26 14 0 0 1 52 0Z`)
      .join('') +
    'M40 254h92v14c-26-7-66-7-92 0Z',
  roof: topBox(16, 128, 260, hfDepth),
  trim: topBox(40, 254, 92, 14),
  side: sideBox(276, 128, hfDepth, 172) + box(48, 266, 76, 34) + sideBox(132, 254, 14, 14),
  line:
    range(5)
      .map(i => `M${22 + i * 52} 128a20 10 0 0 1 40 0`)
      .join('') +
    hfRows
      .map(
        y => `M16 ${y + 22}H276` + seg([276, y + 22], [276 + hfDepth * DX, y + 22 + hfDepth * DY])
      )
      .join('') +
    range(4)
      .map(i => `M${68 + i * 52} 128V300`)
      .join('') +
    hfRows
      .flatMap((y, r) =>
        hfCols
          .filter((_, c) => !(r === 4 && c >= 1 && c <= 3))
          .map(x => `M${x + 6} ${y}v16M${x + 11} ${y}v16`)
      )
      .join('') +
    'M48 266V300M124 266V300',
  ...rooms(hfWins, hfLitIdx),
  window:
    hfWins.filter((_, i) => !hfLitIdx.includes(i)).join('') +
    hfRows.flatMap(y => [8, 22].map(o => sideWin(276, y, o, 10, 16))).join(''),
}

const annaDepth = 52
export const auditorium: Building = {
  name: 'auditorium',
  width: 310,
  tint: 'teal',
  mass:
    box(22, 212, 232, 88) +
    box(10, 194, 256, 20) +
    poly([56, 300], [92, 262], [116, 262], [116, 276], [82, 300]) +
    poly([176, 300], [212, 262], [236, 262], [236, 276], [202, 300]),
  roof: topBox(10, 194, 256, annaDepth),
  side: sideBox(254, 214, annaDepth, 86) + sideBox(266, 194, annaDepth, 20) + box(22, 214, 232, 8),
  line:
    range(7)
      .map(i => `M${34 + i * 34} 214V300`)
      .join('') +
    'M56 300L92 262H116M176 300L212 262H236' +
    'M70 292h14M78 284h14M86 276h14M190 292h14M198 284h14M206 276h14' +
    'M108 240V262M96 246h24M228 240V262M216 246h24',
  lit: [box(96, 240, 24, 22), box(216, 240, 24, 22)],
  window: [10, 28].map(o => sideWin(254, 238, o, 12, 26)).join(''),
}

export const gate: Building = {
  name: 'gate',
  width: 480,
  tint: 'violet',
  mass:
    box(8, 234, 56, 12) +
    box(416, 234, 56, 12) +
    box(64, 172, 20, 128) +
    box(88, 156, 20, 144) +
    box(372, 156, 20, 144) +
    box(396, 172, 20, 128) +
    box(126, 114, 34, 186) +
    box(118, 238, 50, 62) +
    box(320, 114, 34, 186) +
    box(312, 238, 50, 62) +
    box(218, 102, 44, 198) +
    box(210, 214, 60, 86),
  roof:
    topBox(126, 114, 34, 22) +
    topBox(218, 102, 44, 14) +
    topBox(320, 114, 34, 22) +
    topBox(8, 234, 56, 18) +
    topBox(416, 234, 56, 18),
  side:
    sideBox(84, 172, 12, 128) +
    sideBox(108, 156, 12, 144) +
    sideBox(160, 114, 22, 124) +
    sideBox(168, 238, 22, 62) +
    sideBox(262, 102, 14, 112) +
    sideBox(270, 214, 14, 86) +
    sideBox(354, 114, 22, 124) +
    sideBox(362, 238, 22, 62) +
    sideBox(392, 156, 12, 144) +
    sideBox(416, 172, 12, 128) +
    sideBox(472, 234, 16, 12) +
    box(135, 124, 5, 24) +
    box(232, 114, 5, 18) +
    box(329, 124, 5, 24) +
    box(14, 246, 46, 54) +
    box(420, 246, 46, 54),
  line:
    [156, 180, 204, 228].map(y => `M126 ${y}h34M320 ${y}h34`).join('') +
    [146, 170, 194, 234, 258, 282].map(y => `M218 ${y}h44`).join('') +
    'M20 246V300M36 246V300M52 246V300M428 246V300M444 246V300M460 246V300' +
    'M168 282H210M270 282H312M206 296H274',
  lit: [
    box(130, 254, 24, 20),
    box(324, 254, 24, 20),
    box(140, 124, 11, 24),
    box(237, 114, 11, 18),
    box(334, 124, 11, 24),
  ],
  window:
    box(70, 182, 8, 12) +
    box(94, 166, 8, 12) +
    box(378, 166, 8, 12) +
    box(402, 182, 8, 12) +
    sideWin(160, 124, 6, 10, 24) +
    sideWin(354, 124, 6, 10, 24),
}

export function Tree({
  x,
  y = 300,
  size = 1,
  kind = 0,
}: {
  x: number
  y?: number
  size?: number
  kind?: 0 | 1 | 2
}) {
  const s = size
  if (kind === 2) {
    return (
      <g className={styles.tree} transform={`translate(${n(x)} ${n(y)}) scale(${n(s)})`}>
        <path className={styles.trunk} d="M0 0c1-18 3-36 1-54" />
        <path
          className={styles.foliage}
          d="M1-54c-12-9-22-4-26 3 9-3 18-2 26-3Zm0 0c-8-14-18-13-22-8 8-1 15 2 22 8Zm0 0c4-14 14-14 21-8-7-2-14 1-21 8Zm0 0c12-9 22-4 26 4-8-3-17-3-26-4Zm0 0c10 1 17 7 19 14-6-6-12-10-19-14Zm0 0c-10 1-17 7-19 14 6-6 12-10 19-14Z"
        />
      </g>
    )
  }
  const canopy =
    kind === 1
      ? 'M-24-28c-6-12 4-24 16-24 5-10 21-10 26 0 11 1 18 12 12 24-4 7-13 9-20 8-5 4-14 4-19 0-7 1-12-2-15-8Z'
      : 'M-20-26c-5-9 1-20 11-21 4-9 16-11 22-3 10-1 16 9 12 19-3 7-11 9-18 8-6 3-13 3-17 0-5 1-8-1-10-3Z'
  const shade =
    kind === 1
      ? 'M2-50c9-2 15 5 16 12 9 1 14 10 9 20-4 6-12 8-19 7-4 2-9 2-12 0 11-3 17-12 15-23-1-8-4-13-9-16Z'
      : 'M2-46c8-1 13 4 14 11 8 1 12 8 8 17-3 5-10 7-16 6-3 2-7 2-10 0 9-3 14-10 12-20-1-7-4-11-8-14Z'
  return (
    <g className={styles.tree} transform={`translate(${n(x)} ${n(y)}) scale(${n(s)})`}>
      <path className={styles.foliage} d={canopy} />
      <path className={styles.foliageShade} d={shade} />
      <path className={styles.trunk} d="M0 0v-28M0-18l-8-10M0-21l9-9" />
    </g>
  )
}

export const order = (index: number) => ({ '--n': index }) as CSSProperties

export function Drawing({ of, first = 0 }: { of: Building; first?: number }) {
  return (
    <g className={styles.building} data-tint={of.tint}>
      {of.roof && <path className={styles.roof} d={of.roof} />}
      <path className={styles.mass} d={of.mass} />
      {of.trim && <path className={styles.roof} d={of.trim} />}
      {of.side && <path className={styles.side} d={of.side} />}
      {of.glass && <path className={styles.glass} d={of.glass} />}
      {of.window && <path className={styles.window} d={of.window} />}
      {of.lit.map((d, i) => (
        <path key={i} className={styles.room} d={d} style={order(first + i * 3)} />
      ))}
      <path className={styles.detail} d={of.line} />
      {of === canteen && (
        <g className={styles.steam}>
          <path d="M202 176c-6-7 6-12 0-19s5-12 1-18" />
          <path d="M209 176c-5-6 5-11 0-17s4-10 1-15" />
        </g>
      )}
    </g>
  )
}

const facades: Record<string, Building> = {
  ...Object.fromEntries([library, canteen, sjt, smv, mb].map(place => [place.name, place])),
  VTOP: prp,
}

export function Facade({ name }: { name: string }) {
  const of = facades[name]
  if (!of) return null
  return (
    <svg className={`${tower.tower} ${styles.facade}`} viewBox={`0 0 ${of.width} 302`} aria-hidden>
      <Drawing of={of} />
    </svg>
  )
}
