'use client'

import { useState, type CSSProperties } from 'react'
import {
  auditorium,
  canteen,
  Drawing,
  gandhi,
  hostel,
  library,
  mb,
  prp,
  sjt,
  smv,
  Tree,
  type Building,
} from '../buildings'
import styles from '../buildings.module.css'
import { Tower } from '../campus-tower'
import tower from '../campus-tower.module.css'
import type { Tool } from './lookups'

/** A building standing with its left end at `x` and its foot at `y`. */
type Spot = { of: Building; x: number; y: number; scale: number }
/** `span` is the strip of the picture that opens the lookup, in percent from the left. */
type Place = Spot & { tool: Tool; span: [from: number, to: number] }
type Scene = {
  size: [width: number, height: number]
  horizon: number
  /** The rest of the campus, faint behind. The stepped tower is measured from its centre. */
  far: Spot[]
  tower: Omit<Spot, 'of'>
  places: Place[]
  trees: [x: number, y: number, size: number, kind: 0 | 1 | 2][]
}

const wide: Scene = {
  size: [1440, 352],
  horizon: 268,
  far: [
    { of: auditorium, x: -330, y: 270, scale: 0.7 },
    { of: hostel, x: -62, y: 270, scale: 0.62 },
    { of: prp, x: 812, y: 270, scale: 0.7 },
    { of: gandhi, x: 1300, y: 270, scale: 0.6 },
  ],
  tower: { x: 392, y: 270, scale: 0.235 },
  places: [
    { tool: 'past papers', of: library, x: 26, y: 288, scale: 0.8, span: [1, 19.6] },
    { tool: 'mess menu', of: canteen, x: 276, y: 296, scale: 0.86, span: [19.6, 33.8] },
    { tool: 'syllabi', of: sjt, x: 474, y: 284, scale: 0.84, span: [33.8, 54.6] },
    { tool: 'faculty', of: smv, x: 798, y: 296, scale: 0.78, span: [54.6, 76.8] },
    { tool: 'placements', of: mb, x: 1090, y: 288, scale: 0.68, span: [76.8, 94.8] },
  ],
  trees: [
    [8, 292, 1, 1],
    [262, 298, 0.95, 0],
    [508, 304, 0.8, 2],
    [806, 304, 0.95, 1],
    [1092, 302, 0.9, 0],
    [1414, 296, 1, 2],
  ],
}

const narrow: Scene = {
  size: [430, 128],
  horizon: 90,
  far: [{ of: prp, x: 252, y: 91, scale: 0.29 }],
  tower: { x: 118, y: 91, scale: 0.093 },
  places: [
    { tool: 'past papers', of: library, x: -8, y: 97, scale: 0.31, span: [0, 21] },
    { tool: 'mess menu', of: canteen, x: 82, y: 103, scale: 0.36, span: [21, 40.5] },
    { tool: 'syllabi', of: sjt, x: 146, y: 95, scale: 0.36, span: [40.5, 59] },
    { tool: 'faculty', of: smv, x: 238, y: 102, scale: 0.31, span: [59, 77.5] },
    { tool: 'placements', of: mb, x: 316, y: 97, scale: 0.26, span: [77.5, 100] },
  ],
  trees: [
    [84, 101, 0.42, 0],
    [180, 104, 0.36, 2],
    [240, 103, 0.42, 1],
    [424, 101, 0.42, 0],
  ],
}

const stand = ({ x, y, scale }: Omit<Spot, 'of'>, foot = 300) =>
  `translate(${x} ${+(y - foot * scale).toFixed(2)}) scale(${scale})`

function Picture({ scene, active, missing }: { scene: Scene; active?: Tool; missing?: Tool }) {
  const { size, horizon, places } = scene
  const edge = size[0] * 2
  return (
    <svg
      className={`${tower.tower} ${styles.scene}`}
      viewBox={`0 0 ${size[0]} ${size[1]}`}
      aria-hidden
    >
      <g className={styles.skyline}>
        <g className={styles.building} data-tint="violet" transform={stand(scene.tower, 900)}>
          <Tower />
        </g>
        {scene.far.map(spot => (
          <g key={spot.of.name + spot.x} transform={stand(spot)}>
            <Drawing of={spot.of} />
          </g>
        ))}
      </g>
      <path
        className={styles.ground}
        d={`M${-edge} ${horizon}H${edge * 2}V${size[1] + size[0]}H${-edge}Z`}
      />
      {/* Whatever stands nearer is drawn later. */}
      {[...places]
        .sort((a, b) => a.y - b.y)
        .map((place, i) => (
          <g
            key={place.tool}
            className={styles.landmark}
            data-active={active === place.tool || undefined}
            style={{ '--i': i } as CSSProperties}
          >
            <g transform={stand(place)}>
              {place.tool === missing ? (
                <path className={styles.missing} d={place.of.mass} />
              ) : (
                <Drawing of={place.of} first={i * 2} />
              )}
            </g>
          </g>
        ))}
      {scene.trees.map(([x, y, treeSize, kind]) => (
        <Tree key={x} x={x} y={y} size={treeSize} kind={kind} />
      ))}
    </svg>
  )
}

/** The campus, standing on the bottom edge of whatever it is put in. */
export function CampusScene({
  open,
  busy = false,
  missing,
}: {
  open?: (tool: Tool) => void
  busy?: boolean
  /** A building that isn't there, only the outline of where it would stand. */
  missing?: Tool
}) {
  const [active, setActive] = useState<Tool>()
  const Wrapper = open ? 'nav' : 'div'
  return (
    <Wrapper
      aria-label={open && 'lookups'}
      aria-hidden={!open || undefined}
      className={styles.compound}
      data-busy={busy || undefined}
      data-quiet={!open || undefined}
    >
      {[wide, narrow].map(scene => (
        <div key={scene.size[0]} className={scene === wide ? styles.wide : styles.narrow}>
          <Picture scene={scene} active={active} missing={missing} />
          {open &&
            scene.places.map(({ tool, span: [from, to] }) => (
              <button
                key={tool}
                type="button"
                className={styles.place}
                style={{ left: `${from}%`, width: `${to - from}%` }}
                disabled={busy}
                onPointerEnter={() => setActive(tool)}
                onPointerLeave={() => setActive(undefined)}
                onFocus={() => setActive(tool)}
                onBlur={() => setActive(undefined)}
                onClick={() => open(tool)}
              >
                {tool}
              </button>
            ))}
        </div>
      ))}
    </Wrapper>
  )
}
