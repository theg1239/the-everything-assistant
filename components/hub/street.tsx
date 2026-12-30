'use client'

import { useState, type CSSProperties } from 'react'
import {
  auditorium,
  canteen,
  Drawing,
  gandhi,
  hostel,
  hostelF,
  library,
  mb,
  prp,
  sjt,
  smv,
  Tree,
  type Building,
  type Tint,
} from '../buildings'
import styles from '../buildings.module.css'
import { Tower } from '../campus-tower'
import tower from '../campus-tower.module.css'
import type { Tool } from './lookups'

type Hotspot = {
  tool: Tool
  building: Building
  /** SVG placement of the building: x, ground baseline y, and scale. */
  x: number
  y: number
  scale: number
  /** Non-overlapping percentage hit box [left, top, width, height] in stage coordinates. */
  box: readonly [left: number, top: number, width: number, height: number]
}

const tintVar = (tint: Tint) => ({ '--ink': `var(--tint-${tint})` }) as CSSProperties

/** Campus lamp post along roads and walkways. */
function Lamp({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path className={styles.lampPost} d="M0 0V-30m0-26l6-3" />
      <circle className={styles.lampGlow} cx={6} cy={-29} r={2.2} />
    </g>
  )
}

/**
 * Desktop panoramic compound (1440 x 454):
 * Mirrors the real campus spatial zones:
 * - Far ridge of hills with Hostel towers, Technology Tower, PRP, Anna Auditorium and Gandhi Block.
 * - Midground and foreground campus road, circular plaza, walkways and lawns anchoring the five
 *   lookup landmarks at staggered depths and heights with clear, non-overlapping label placement.
 */
const desktopLandmarks: readonly Hotspot[] = [
  {
    tool: 'past papers',
    building: library,
    x: 34,
    y: 344,
    scale: 0.74,
    box: [2, 34, 19.2, 57],
  },
  {
    tool: 'mess menu',
    building: canteen,
    x: 344,
    y: 382,
    scale: 0.82,
    box: [23.2, 48, 16.4, 48],
  },
  {
    tool: 'syllabi',
    building: sjt,
    x: 562,
    y: 322,
    scale: 0.74,
    box: [40.2, 16, 20.6, 68],
  },
  {
    tool: 'faculty',
    building: smv,
    x: 874,
    y: 370,
    scale: 0.72,
    box: [61.5, 44, 17.4, 50],
  },
  {
    tool: 'placements',
    building: mb,
    x: 1120,
    y: 346,
    scale: 0.64,
    box: [79.4, 33, 19.8, 59],
  },
]

/**
 * Mobile staggered 2-tier compound (430 x 396):
 * Packs all five lookup landmarks into two clear depth tiers with a dedicated walkway strip
 * below each tier so labels never cover building architecture and every hit box stays disjoint.
 */
const mobileLandmarks: readonly Hotspot[] = [
  {
    tool: 'past papers',
    building: library,
    x: 4,
    y: 202,
    scale: 0.35,
    box: [0.5, 20, 31, 40],
  },
  {
    tool: 'syllabi',
    building: sjt,
    x: 136,
    y: 188,
    scale: 0.38,
    box: [32.5, 9, 35, 48],
  },
  {
    tool: 'placements',
    building: mb,
    x: 288,
    y: 202,
    scale: 0.295,
    box: [68.5, 21, 31, 39],
  },
  {
    tool: 'mess menu',
    building: canteen,
    x: 16,
    y: 350,
    scale: 0.64,
    box: [2, 65, 46, 34],
  },
  {
    tool: 'faculty',
    building: smv,
    x: 212,
    y: 350,
    scale: 0.58,
    box: [50, 64, 48, 35],
  },
]

function DesktopCompound({
  active,
  quiet,
}: {
  active: Tool | null
  quiet: boolean
}) {
  return (
    <svg className={`${tower.tower} ${styles.sceneSvg}`} viewBox="0 0 1440 454" aria-hidden>
      {/* Distant hills extending past frame edges for ultra-wide viewports */}
      <path
        className={styles.hills}
        d="M-220 245L110 166L260 202L430 128L610 184L790 118L980 180L1160 136L1340 190L1660 148V330H-220Z"
      />
      <path
        className={styles.hillsNear}
        d="M-220 264L160 216L340 240L540 194L740 230L960 188L1180 232L1370 200L1660 236V340H-220Z"
      />

      {/* Back lawn shelf separating far background buildings from midground */}
      <path
        className={styles.lawn}
        d="M-220 266Q320 250 720 260T1660 264V340H-220Z"
      />

      {/* Far background campus skyline (smaller, quieter, partially behind midground and trees) */}
      <g className={styles.farLayer}>
        {/* Men's Hostel M Block on far left */}
        <g transform="translate(8 96) scale(0.56)">
          <Drawing of={hostel} />
        </g>
        {/* F Block Hostel peeking behind Library */}
        <g transform="translate(184 128) scale(0.44)">
          <Drawing of={hostelF} />
        </g>
        {/* Technology Tower rising behind Canteen and Library */}
        <g className={styles.building} data-tint="violet" transform="translate(410 100) scale(0.185)">
          <Tower />
        </g>
        {/* Pearl Research Park with round clock behind SJT and SMV */}
        <g transform="translate(838 112) scale(0.52)">
          <Drawing of={prp} />
        </g>
        {/* Anna Auditorium tucked behind Main Building */}
        <g transform="translate(1078 134) scale(0.46)">
          <Drawing of={auditorium} />
        </g>
        {/* Gandhi Block studio frames at far right */}
        <g transform="translate(1262 126) scale(0.48)">
          <Drawing of={gandhi} />
        </g>
      </g>

      {/* Midground tree line softening the transition from far towers */}
      <Tree x={16} y={288} size={0.85} kind={1} />
      <Tree x={294} y={284} size={0.8} kind={0} />
      <Tree x={330} y={292} size={0.95} kind={1} />
      <Tree x={548} y={282} size={0.85} kind={0} />
      <Tree x={854} y={286} size={0.92} kind={1} />
      <Tree x={1094} y={288} size={0.86} kind={0} />
      <Tree x={1398} y={292} size={0.9} kind={1} />

      {/* Midground terrain plane and connecting campus walkways */}
      <path
        className={styles.lawn}
        d="M-220 318Q360 302 720 314T1660 318V454H-220Z"
      />
      {/* Main sweeping campus road curving through the compound */}
      <path
        className={styles.road}
        d="M-220 356Q240 344 510 364T1030 358Q1240 348 1660 362V402Q1240 388 1030 396T510 400Q240 380 -220 392Z"
      />
      {/* Subtle centre lane dashed line and pedestrian walkways to entrances */}
      <path
        className={styles.pathLine}
        strokeDasharray="10 10"
        d="M-180 374Q240 362 510 382T1030 377Q1240 368 1620 380"
      />
      <path
        className={styles.pathLine}
        d="M150 344L172 364M716 322L706 370M1006 370L996 386M1262 346L1254 366"
      />
      {/* Circular plaza island in front of Main Building */}
      <ellipse className={styles.lawn} cx={1262} cy={368} rx={48} ry={9.5} />
      {/* Low campus boundary kerb walls */}
      <path
        className={styles.wall}
        d="M24 352h76v5H24ZM584 328h110v5H584ZM742 328h104v5H742ZM1346 354h66v5h-66Z"
      />

      {/* Back-tier interactive building: SJT (tall centre anchor, y = 322) */}
      {desktopLandmarks
        .filter(l => l.y <= 330)
        .map((item, idx) => (
          <g
            key={item.tool}
            className={styles.landmark}
            data-active={!quiet && active === item.tool ? '' : undefined}
            style={{ '--i': idx + 2 } as CSSProperties}
          >
            <g transform={`translate(${item.x} ${item.y - 300 * item.scale}) scale(${item.scale})`}>
              <Drawing of={item.building} first={idx * 2} />
            </g>
          </g>
        ))}

      {/* Midground trees and palms framing SJT, Library and Main Building */}
      <Tree x={324} y={338} size={0.82} kind={2} />
      <Tree x={548} y={332} size={0.78} kind={2} />
      <Tree x={858} y={336} size={0.86} kind={0} />
      <Tree x={1108} y={342} size={0.82} kind={2} />
      <Tree x={1412} y={348} size={0.86} kind={2} />

      {/* Mid-tier interactive buildings: Central Library (y = 344) and Main Building (y = 346) */}
      {desktopLandmarks
        .filter(l => l.y > 330 && l.y <= 355)
        .map((item, idx) => (
          <g
            key={item.tool}
            className={styles.landmark}
            data-active={!quiet && active === item.tool ? '' : undefined}
            style={{ '--i': idx * 4 } as CSSProperties}
          >
            <g transform={`translate(${item.x} ${item.y - 300 * item.scale}) scale(${item.scale})`}>
              <Drawing of={item.building} first={idx * 3 + 1} />
            </g>
          </g>
        ))}

      {/* Foreground interactive buildings: SMV Hexagon (y = 370) and Darling Canteen (y = 382) */}
      {desktopLandmarks
        .filter(l => l.y > 355)
        .map((item, idx) => (
          <g
            key={item.tool}
            className={styles.landmark}
            data-active={!quiet && active === item.tool ? '' : undefined}
            style={{ '--i': idx * 2 + 1 } as CSSProperties}
          >
            <g transform={`translate(${item.x} ${item.y - 300 * item.scale}) scale(${item.scale})`}>
              <Drawing of={item.building} first={idx * 2 + 3} />
            </g>
          </g>
        ))}

      {/* Foreground trees and campus street lamps */}
      <Tree x={294} y={376} size={0.88} kind={1} />
      <Tree x={582} y={382} size={0.74} kind={0} />
      <Tree x={854} y={378} size={0.78} kind={1} />
      <Tree x={1382} y={374} size={0.76} kind={0} />
      <Lamp x={246} y={362} scale={0.9} />
      <Lamp x={622} y={368} scale={0.9} />
      <Lamp x={838} y={366} scale={0.9} />
      <Lamp x={1124} y={364} scale={0.9} />
    </svg>
  )
}

function MobileCompound({
  active,
  quiet,
}: {
  active: Tool | null
  quiet: boolean
}) {
  return (
    <svg className={`${tower.tower} ${styles.sceneSvg}`} viewBox="0 0 430 396" aria-hidden>
      {/* Distant hills behind campus */}
      <path
        className={styles.hills}
        d="M-20 144L54 104L132 126L216 86L302 120L376 96L450 124V220H-20Z"
      />
      <path
        className={styles.lawn}
        d="M-20 194Q120 184 220 192T450 194V396H-20Z"
      />

      {/* Quiet distant silhouettes behind the back tier */}
      <g className={styles.farLayerMobile}>
        <g className={styles.building} data-tint="violet" transform="translate(96 70) scale(0.082)">
          <Tower />
        </g>
        <g transform="translate(278 78) scale(0.26)">
          <Drawing of={prp} />
        </g>
      </g>

      {/* Back-tier interactive landmarks: Library, SJT, Main Building */}
      {mobileLandmarks.slice(0, 3).map((item, idx) => (
        <g
          key={item.tool}
          className={styles.landmark}
          data-active={!quiet && active === item.tool ? '' : undefined}
          style={{ '--i': idx } as CSSProperties}
        >
          <g transform={`translate(${item.x} ${item.y - 300 * item.scale}) scale(${item.scale})`}>
            <Drawing of={item.building} first={idx * 2} />
          </g>
        </g>
      ))}

      {/* Midground road separating back tier and foreground tier (also seats back-tier labels cleanly) */}
      <path
        className={styles.road}
        d="M-20 212Q110 204 220 214T450 210V246Q330 250 220 248T-20 246Z"
      />
      <Tree x={132} y={206} size={0.5} kind={1} />
      <Tree x={294} y={206} size={0.48} kind={2} />
      <Lamp x={198} y={214} scale={0.62} />
      <Lamp x={386} y={214} scale={0.62} />

      {/* Foreground lawn and lower walkway band (seats front-tier labels cleanly) */}
      <path className={styles.lawn} d="M-20 346Q130 338 220 344T450 344V396H-20Z" />
      <path className={styles.road} d="M-20 356Q130 350 220 356T450 354V392H-20Z" />

      {/* Foreground-tier interactive landmarks: Darling Canteen and SMV Hexagon */}
      {mobileLandmarks.slice(3).map((item, idx) => (
        <g
          key={item.tool}
          className={styles.landmark}
          data-active={!quiet && active === item.tool ? '' : undefined}
          style={{ '--i': idx + 3 } as CSSProperties}
        >
          <g transform={`translate(${item.x} ${item.y - 300 * item.scale}) scale(${item.scale})`}>
            <Drawing of={item.building} first={idx * 2 + 4} />
          </g>
        </g>
      ))}

      <Tree x={12} y={346} size={0.58} kind={0} />
      <Tree x={202} y={348} size={0.56} kind={1} />
      <Tree x={418} y={346} size={0.54} kind={2} />
    </svg>
  )
}

function Hotspots({
  items,
  active,
  busy,
  onHover,
  open,
}: {
  items: readonly Hotspot[]
  active: Tool | null
  busy: boolean
  onHover: (tool: Tool | null) => void
  open: (tool: Tool) => void
}) {
  return (
    <>
      {items.map(({ tool, building, box: [left, top, width, height] }) => {
        const isActive = active === tool
        return (
          <button
            key={tool}
            type="button"
            className={styles.hotspot}
            data-active={isActive || undefined}
            style={{
              ...tintVar(building.tint),
              left: `${left}%`,
              top: `${top}%`,
              width: `${width}%`,
              height: `${height}%`,
            }}
            disabled={busy}
            onMouseEnter={() => onHover(tool)}
            onMouseLeave={() => onHover(null)}
            onFocus={() => onHover(tool)}
            onBlur={() => onHover(null)}
            onClick={() => open(tool)}
          >
            <span className={styles.hotspotLabel}>{tool}</span>
          </button>
        )
      })}
    </>
  )
}

/**
 * The layered campus compound scene.
 * Renders interactively with lookup hotspots when `open` is provided,
 * or as a quiet non-interactive architectural band when `quiet` is set (e.g. signed-out home).
 */
export function CampusScene({
  open,
  busy = false,
  quiet = false,
  className,
}: {
  open?: (tool: Tool) => void
  busy?: boolean
  quiet?: boolean
  className?: string
}) {
  const [active, setActive] = useState<Tool | null>(null)
  const interactive = Boolean(open && !quiet)
  const Wrapper = interactive ? 'nav' : 'div'

  return (
    <Wrapper
      aria-label={interactive ? 'lookups' : undefined}
      aria-hidden={!interactive || undefined}
      className={`${styles.compound}${className ? ` ${className}` : ''}`}
      data-busy={busy || undefined}
      data-quiet={!interactive || undefined}
    >
      <div className={`${styles.stage} ${styles.desktopStage}`}>
        <DesktopCompound active={active} quiet={!interactive} />
        {interactive && open && (
          <Hotspots
            items={desktopLandmarks}
            active={active}
            busy={busy}
            onHover={setActive}
            open={open}
          />
        )}
      </div>
      <div className={`${styles.stage} ${styles.mobileStage}`}>
        <MobileCompound active={active} quiet={!interactive} />
        {interactive && open && (
          <Hotspots
            items={mobileLandmarks}
            active={active}
            busy={busy}
            onHover={setActive}
            open={open}
          />
        )}
      </div>
    </Wrapper>
  )
}

/** Interactive campus compound for the study hub lookups. */
export function Street({ open, busy }: { open: (tool: Tool) => void; busy: boolean }) {
  return <CampusScene open={open} busy={busy} />
}
