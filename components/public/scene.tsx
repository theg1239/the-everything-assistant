import type { ReactNode } from 'react'
import {
  auditorium,
  canteen,
  Drawing,
  gandhi,
  gate,
  hostel,
  hostelF,
  library,
  mb,
  prp,
  sjt,
  smv,
  Tree,
} from '../buildings'
import styles from './scene.module.css'

const places = {
  auditorium,
  canteen,
  gandhi,
  gate,
  hostel,
  hostelF,
  library,
  mb,
  prp,
  sjt,
  smv,
} as const
export type Place = keyof typeof places
export const tintOf = (at: Place) => places[at].tint

const stars =
  'M40 30h.01M196 22h.01M262 74h.01M330 34h.01M402 58h.01M468 20h.01M540 70h.01M574 96h.01M300 110h.01M512 112h.01'

function Hero({
  at,
  title,
  note,
  above,
  children,
}: {
  at: Place
  title: string
  note?: ReactNode
  above?: ReactNode
  children?: ReactNode
}) {
  const of = places[at]
  return (
    <div className={styles.hero}>
      <svg
        aria-hidden
        className={styles.stars}
        viewBox="0 0 640 240"
        preserveAspectRatio="xMidYMin slice"
      >
        <path d={stars} />
      </svg>
      <svg aria-hidden className={styles.hills} viewBox="0 0 1600 200" preserveAspectRatio="none">
        <path d="M0 200V128L220 74L470 132L760 38L1010 118L1290 56L1600 124V200Z" />
      </svg>
      <div className="relative mx-auto max-w-[76rem] px-5 pt-8 sm:px-8 md:flex md:min-h-[17rem] md:flex-col md:justify-center md:py-12 lg:min-h-[21rem]">
        <div className="md:max-w-[54%]">
          {above}
          <h1 className="text-balance text-[clamp(2.5rem,5.4vw,4.25rem)] font-light leading-[1.02] tracking-[-0.045em]">
            {title}
          </h1>
          {note && (
            <p className="mt-4 max-w-[30rem] text-pretty text-[1.0625rem] leading-relaxed text-muted-foreground">
              {note}
            </p>
          )}
          {children}
        </div>
      </div>
      <svg
        aria-hidden
        className={styles.place}
        viewBox={`-120 0 ${of.width + 190} 300`}
        preserveAspectRatio="xMaxYMax meet"
      >
        <Tree x={-86} size={1.05} kind={1} />
        <g className={styles.lamp} transform="translate(-34 300)">
          <path vectorEffect="non-scaling-stroke" d="M0 0V-62m0-4l10-6" />
          <circle cx={12} cy={-71} r={4} />
        </g>
        <Drawing of={of} />
        <Tree x={of.width + 44} size={0.92} kind={2} />
      </svg>
    </div>
  )
}

export function PlaceCard({ at, children }: { at: Place; children: ReactNode }) {
  const of = places[at]
  return (
    <div
      data-tint={of.tint}
      className={
        styles.card +
        ' relative h-full min-h-[12rem] overflow-hidden rounded-[26px] p-6 pb-[7rem] sm:min-h-[16.5rem] sm:pb-[9.5rem] shadow-lift'
      }
    >
      {children}
      <svg
        aria-hidden
        className={styles.place}
        viewBox={`0 0 ${of.width} 300`}
        preserveAspectRatio="xMaxYMax meet"
      >
        <Drawing of={of} />
      </svg>
    </div>
  )
}

export { Hero, styles as sceneStyles }
