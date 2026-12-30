import type { ComponentProps } from 'react'

/**
 * Drawn for this app on a 24 unit grid, in the same thin line as the campus tower.
 * `lit` is the faint filled area, like a window with its light on. Its colour is `--lit`. `solid` is full strength.
 */
type Drawing = { line?: string; lit?: string; solid?: string; turn?: boolean }
export type IconProps = ComponentProps<'svg'> & { size?: number }

const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`
const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`

function draw({ line = '', lit, solid, turn }: Drawing) {
  return function Icon({ size = 20, ...props }: IconProps) {
    return (
      <svg
        width={`${size / 16}rem`}
        height={`${size / 16}rem`}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden={props['aria-label'] ? undefined : true}
        {...props}
      >
        <g transform={turn ? 'rotate(180 12 12)' : undefined}>
          {lit && <path d={lit} fill="var(--lit)" fillOpacity={0.35} stroke="none" />}
          {solid && <path d={solid} fill="currentColor" stroke="none" />}
          <path d={(lit ?? '') + line} />
        </g>
      </svg>
    )
  }
}

const plate =
  'M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5V14a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4A2.5 2.5 0 0 1 4 14z'
const thumb = {
  lit: 'M7.5 10.5l3.6-6.6c1.6 0 2.6 1.2 2.3 2.8l-.6 3.1h4.9a2 2 0 0 1 2 2.4l-1.2 6a2.3 2.3 0 0 1-2.3 1.9H7.5z',
  line: 'M7.5 10.5h-3v9.6h3',
}
const wind = 'M4.2 4.5v4.8H9M4.6 9.1A8.3 8.3 0 1 1 3.8 13'
const loop = 'M17 3.5l3 3-3 3M4 11.5v-1a4 4 0 0 1 4-4h12M7 20.5l-3-3 3-3M20 12.5v1a4 4 0 0 1-4 4H4'

export const X = /* @__PURE__ */ draw({ line: 'M6.5 6.5l11 11M17.5 6.5l-11 11' })
export const Plus = /* @__PURE__ */ draw({ line: 'M12 5v14M5 12h14' })
export const Minus = /* @__PURE__ */ draw({ line: 'M5 12h14' })
export const Check = /* @__PURE__ */ draw({ line: 'M5 12.8L9.4 17 19 7' })
export const ChevronRight = /* @__PURE__ */ draw({ line: 'M9.5 6.5L15 12l-5.5 5.5' })
export const ChevronLeft = /* @__PURE__ */ draw({ line: 'M14.5 6.5L9 12l5.5 5.5' })
export const ChevronDown = /* @__PURE__ */ draw({ line: 'M6.5 9.5L12 15l5.5-5.5' })
export const ChevronUp = /* @__PURE__ */ draw({ line: 'M6.5 14.5L12 9l5.5 5.5' })
export const ArrowLeft = /* @__PURE__ */ draw({ line: 'M20 12H4.5M10.5 5.5L4 12l6.5 6.5' })
export const ArrowRight = /* @__PURE__ */ draw({ line: 'M4 12h15.5M13.5 5.5L20 12l-6.5 6.5' })
export const ArrowUp = /* @__PURE__ */ draw({ line: 'M12 20V4.5M5.5 10.5L12 4l6.5 6.5' })
export const WindowIcon = /* @__PURE__ */ draw({
  lit: 'M6 11h6v5H6zM12 6.2a6 6 0 0 1 6 4.8h-6z',
  line: 'M6 19v-8a6 6 0 0 1 12 0v8M12 5v14M6 11h12M6 16h12M4 19.5h16',
})
export const Undo = /* @__PURE__ */ draw({
  line: 'M8.5 5L4 9.5 8.5 14M4 9.5h10a5 5 0 0 1 0 10h-3.5',
})
export const Retry = /* @__PURE__ */ draw({ line: wind })
export const History = /* @__PURE__ */ draw({ line: wind + 'M12 8v4.2l3 1.8' })
export const Refresh = /* @__PURE__ */ draw({
  line: 'M19.8 4.5v4.6h-4.6M4.2 19.5v-4.6h4.6M19.4 9a8 8 0 0 0-14-2.2M4.6 15a8 8 0 0 0 14 2.2',
})
export const Spinner = /* @__PURE__ */ draw({ line: 'M12 3.5a8.5 8.5 0 1 1-8.5 8.5' })
export const Expand = /* @__PURE__ */ draw({
  line: 'M14 4.5h5.5V10M10 19.5H4.5V14M19.5 4.5l-6 6M4.5 19.5l6-6',
})
export const Shrink = /* @__PURE__ */ draw({
  line: 'M19.5 10H14V4.5M4.5 14H10v5.5M14 10l6-6M10 14l-6 6',
})
export const Ellipsis = /* @__PURE__ */ draw({
  solid: circle(5.5, 12, 1.4) + circle(12, 12, 1.4) + circle(18.5, 12, 1.4),
})

export const Search = /* @__PURE__ */ draw({
  lit: circle(10.5, 10.5, 6.5),
  line: 'M15.4 15.4l5.1 5.1',
})
export const Sliders = /* @__PURE__ */ draw({
  lit: circle(15, 7.5, 2.6) + circle(9, 16.5, 2.6),
  line: 'M4 7.5h8.4M17.6 7.5H20M4 16.5h2.4M11.6 16.5H20',
})
export const Grid = /* @__PURE__ */ draw({
  line: box(4, 4, 7, 7, 2) + box(4, 13, 7, 7, 2) + box(13, 13, 7, 7, 2),
  solid: box(12.5, 3.5, 8, 8, 2.4),
})
export const Campus = /* @__PURE__ */ draw({
  lit: 'M8.5 20V7.5L12 4.5l3.5 3V20z',
  line: 'M8.5 11H4v9M15.5 11H20v9M2.5 20h19M12 10v1.5M12 14.5V16',
})
export const Sun = /* @__PURE__ */ draw({
  lit: circle(12, 12, 4),
  line: 'M12 3v1.8M12 19.2V21M3 12h1.8M19.2 12H21M5.6 5.6l1.3 1.3M17.1 17.1l1.3 1.3M5.6 18.4l1.3-1.3M17.1 6.9l1.3-1.3',
})
export const Moon = /* @__PURE__ */ draw({
  lit: 'M20 14.2A8.3 8.3 0 1 1 9.8 4a6.6 6.6 0 0 0 10.2 10.2z',
})
export const Panel = /* @__PURE__ */ draw({
  lit: 'M9.5 4.5H7A3.5 3.5 0 0 0 3.5 8v8A3.5 3.5 0 0 0 7 19.5h2.5z',
  line: 'M9.5 4.5H17A3.5 3.5 0 0 1 20.5 8v8a3.5 3.5 0 0 1-3.5 3.5H9.5',
})
export const Compose = /* @__PURE__ */ draw({
  lit: 'M9.5 14.5l.7-3.3 7.9-7.9a1.85 1.85 0 0 1 2.6 2.6l-7.9 7.9z',
  line: 'M11.5 4.5h-4a3 3 0 0 0-3 3v9a3 3 0 0 0 3 3h9a3 3 0 0 0 3-3v-4',
})
export const Pencil = /* @__PURE__ */ draw({
  lit: 'M4.5 19.5l1-4.6L16.2 4.2a2.2 2.2 0 0 1 3.1 0l.5.5a2.2 2.2 0 0 1 0 3.1L9.1 18.5z',
  line: 'M14 6.5l3.5 3.5',
})
export const Trash = /* @__PURE__ */ draw({
  lit: 'M6.3 7l.9 11.7a1.9 1.9 0 0 0 1.9 1.8h5.8a1.9 1.9 0 0 0 1.9-1.8L17.7 7z',
  line: 'M4.5 7h15M9.5 7V5.2A1.2 1.2 0 0 1 10.7 4h2.6a1.2 1.2 0 0 1 1.2 1.2V7M10.3 11v5.5M13.7 11v5.5',
})
export const Copy = /* @__PURE__ */ draw({
  lit: box(8.5, 8.5, 12, 12, 2.5),
  line: 'M15.5 5.5a2 2 0 0 0-2-2H6A2.5 2.5 0 0 0 3.5 6v7.5a2 2 0 0 0 2 2',
})
export const Archive = /* @__PURE__ */ draw({
  lit: box(3.5, 4.5, 17, 4.5, 1.5),
  line: 'M5 9v8.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9M10 13h4',
})
export const Share = /* @__PURE__ */ draw({
  line: 'M12 14.5V3.8M8 7.5l4-4 4 4M7.5 11H7a2.5 2.5 0 0 0-2.5 2.5V18A2.5 2.5 0 0 0 7 20.5h10a2.5 2.5 0 0 0 2.5-2.5v-4.5A2.5 2.5 0 0 0 17 11h-.5',
})
export const Download = /* @__PURE__ */ draw({
  line: 'M12 4v11M7.5 10.7l4.5 4.5 4.5-4.5M4.5 16v1.5A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5V16',
})
export const OpenOut = /* @__PURE__ */ draw({
  line: 'M13.5 4.5h6v6M19.3 4.7L11 13M18 14v3.5a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2H10',
})
export const Chain = /* @__PURE__ */ draw({
  line: 'M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7l-1.4 1.4M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.4-1.4',
})
export const Paperclip = /* @__PURE__ */ draw({
  line: 'M19.5 11.5l-7.8 7.8a4.7 4.7 0 0 1-6.7-6.7l8.2-8.2a3.2 3.2 0 0 1 4.5 4.5l-8.1 8.1a1.6 1.6 0 0 1-2.3-2.3l7.3-7.3',
})
export const SignIn = /* @__PURE__ */ draw({
  line: 'M13 4.5h4A2.5 2.5 0 0 1 19.5 7v10a2.5 2.5 0 0 1-2.5 2.5h-4M4 12h11M11 8l4 4-4 4',
})
export const SignOut = /* @__PURE__ */ draw({
  line: 'M11 4.5H7A2.5 2.5 0 0 0 4.5 7v10A2.5 2.5 0 0 0 7 19.5h4M9.5 12h11M16.5 8l4 4-4 4',
})
export const Send = /* @__PURE__ */ draw({
  lit: 'M20.5 3.5L3.8 9.7l6.9 3.6 3.6 6.9z',
  line: 'M20.5 3.5l-9.8 9.8',
})

export const Paper = /* @__PURE__ */ draw({
  lit: 'M6 5.5a2 2 0 0 1 2-2h6L18.5 8v10.5a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z',
  line: 'M13.8 3.7v4.5h4.5M9 12.5h6M9 16h4',
})
export const Book = /* @__PURE__ */ draw({
  lit: 'M12 7c1.8-1.6 4.3-2.2 8.5-2.2v13.4c-4.2 0-6.7.6-8.5 2.2z',
  line: 'M12 7c-1.8-1.6-4.3-2.2-8.5-2.2v13.4c4.2 0 6.7.6 8.5 2.2',
})
export const Cap = /* @__PURE__ */ draw({
  lit: 'M2.8 9.5L12 5l9.2 4.5L12 14z',
  line: 'M6.5 11.5v4.8C6.5 17.6 9 19 12 19s5.5-1.4 5.5-2.7v-4.8M21.2 9.5V15',
})
export const Calendar = /* @__PURE__ */ draw({
  lit: 'M4 10V8a2.5 2.5 0 0 1 2.5-2.5h11A2.5 2.5 0 0 1 20 8v2z',
  line: 'M4 10v7.5A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5V10M8.5 3.5v4M15.5 3.5v4',
})
export const Clock = /* @__PURE__ */ draw({ lit: circle(12, 12, 8.5), line: 'M12 7v5.2l3.4 2' })
export const Mail = /* @__PURE__ */ draw({
  lit: box(3.5, 5.5, 17, 13, 2.5),
  line: 'M4.2 7.5l6.4 5a2.3 2.3 0 0 0 2.8 0l6.4-5',
})
export const Chat = /* @__PURE__ */ draw({ lit: plate })
export const ChatAdd = /* @__PURE__ */ draw({ lit: plate, line: 'M12 7.3v6M9 10.3h6' })
export const Bulb = /* @__PURE__ */ draw({
  lit: 'M9 17.5c0-2-3-3.4-3-7.2a6 6 0 0 1 12 0c0 3.8-3 5.2-3 7.2z',
  line: 'M9.8 20.5h4.4',
})
export const Bookmark = /* @__PURE__ */ draw({
  lit: 'M6.5 5.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v15l-5.5-4-5.5 4z',
})
export const ThumbsUp = /* @__PURE__ */ draw(thumb)
export const ThumbsDown = /* @__PURE__ */ draw({ ...thumb, turn: true })
export const Checklist = /* @__PURE__ */ draw({
  line: 'M12 7h8M12 17h8M4 7l1.6 1.6L8.5 5.5M4 17l1.6 1.6 2.9-3.1',
})
export const Utensils = /* @__PURE__ */ draw({
  lit: 'M17.5 14h-2.8V8c0-2.5 1.2-4.2 2.8-4.5z',
  line: 'M17.5 14v6.5M6 3.5v5a2.5 2.5 0 0 0 5 0v-5M8.5 3.5v17',
})
export const Briefcase = /* @__PURE__ */ draw({
  lit: 'M3.5 12.5V10A2.5 2.5 0 0 1 6 7.5h12a2.5 2.5 0 0 1 2.5 2.5v2.5z',
  line: 'M3.5 12.5V17A2.5 2.5 0 0 0 6 19.5h12a2.5 2.5 0 0 0 2.5-2.5v-4.5M8.8 7.5V6a2 2 0 0 1 2-2h2.4a2 2 0 0 1 2 2v1.5',
})

export const User = /* @__PURE__ */ draw({
  lit: circle(12, 8.2, 3.9),
  line: 'M4.8 20c.5-3.9 3.4-6 7.2-6s6.7 2.1 7.2 6',
})
export const Users = /* @__PURE__ */ draw({
  lit: circle(9.3, 8.5, 3.5),
  line: 'M3 19.5c.4-3.5 2.9-5.5 6.3-5.5s5.9 2 6.3 5.5M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.4c1.7.8 2.8 2.5 3 5.1',
})
export const Shield = /* @__PURE__ */ draw({
  lit: 'M12 3.5l7 2.6v5.4c0 4.4-2.8 7.6-7 9-4.2-1.4-7-4.6-7-9V6.1z',
  line: 'M9 11.8l2.2 2.2 4-4.2',
})
export const Fingerprint = /* @__PURE__ */ draw({
  line: 'M6.2 17.8c.7-1.9 1-4 1-6.3a4.8 4.8 0 0 1 9.6 0c0 2.7-.3 5.1-1 7.3M12 11.5c0 3.3-.6 6.2-1.8 8.7M3.9 14c.2-.8.2-1.7.2-2.5a7.9 7.9 0 0 1 13.5-5.6M19.6 9c.3 1.5.4 3.4.1 5.5',
})
export const Phone = /* @__PURE__ */ draw({ lit: box(7, 3, 10, 18, 2.5), line: 'M11 17.8h2' })
export const Key = /* @__PURE__ */ draw({
  lit: circle(8, 16, 4),
  line: 'M10.9 13.1l8.6-8.6M16 8l2.8 2.8',
})
export const Eye = /* @__PURE__ */ draw({
  line: 'M2.8 12S6.2 5.8 12 5.8 21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12z',
  lit: circle(12, 12, 2.8),
})
export const EyeClosed = /* @__PURE__ */ draw({
  line: 'M3 10c2.2 3 5.3 4.6 9 4.6s6.8-1.6 9-4.6M12 14.6V18M6.6 13.2L4.8 16M17.4 13.2l1.8 2.8',
})
export const Plug = /* @__PURE__ */ draw({
  lit: 'M6 8h12v3.5a6 6 0 0 1-12 0z',
  line: 'M8.5 3.5V8M15.5 3.5V8M12 17.5v3',
})
export const Alert = /* @__PURE__ */ draw({
  lit: 'M11.1 4.7L3.2 18.4a1.05 1.05 0 0 0 .9 1.6h15.8a1.05 1.05 0 0 0 .9-1.6L12.9 4.7a1.05 1.05 0 0 0-1.8 0z',
  line: 'M12 9.8v4.4M12 17h.01',
})
export const Done = /* @__PURE__ */ draw({
  lit: circle(12, 12, 8.5),
  line: 'M8.3 12.3l2.5 2.5 4.9-5.3',
})
export const Pulse = /* @__PURE__ */ draw({ line: 'M3 12.5h3.8L9.7 5l4.6 14 2.9-6.5H21' })
export const Zap = /* @__PURE__ */ draw({
  lit: 'M13.5 3.5l-8 10h5.7l-.9 7 8.2-10.3h-5.7z',
})
export const Database = /* @__PURE__ */ draw({
  lit: 'M5 6.5c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3z',
  line: 'M5 6.5v11c0 1.7 3.1 3 7 3s7-1.3 7-3v-11M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3',
})
export const Server = /* @__PURE__ */ draw({
  lit: box(4, 4.5, 16, 6.5, 2),
  line: box(4, 13, 16, 6.5, 2) + 'M7.5 7.75h.01M7.5 16.25h.01',
})

export const Play = /* @__PURE__ */ draw({
  solid: 'M7.5 5.6v12.8a1 1 0 0 0 1.5.9l10.7-6.4a1 1 0 0 0 0-1.7L9 4.7a1 1 0 0 0-1.5.9z',
})
export const Pause = /* @__PURE__ */ draw({
  solid: box(6.5, 5, 4, 14, 1.3) + box(13.5, 5, 4, 14, 1.3),
})
export const Stop = /* @__PURE__ */ draw({ solid: box(6.5, 6.5, 11, 11, 2.5) })
const skip = {
  solid: 'M5.5 6.4v11.2a1 1 0 0 0 1.5.8l8.5-5.6a1 1 0 0 0 0-1.6L7 5.6a1 1 0 0 0-1.5.8z',
  line: 'M18.5 6v12',
}
export const SkipForward = /* @__PURE__ */ draw(skip)
export const SkipBack = /* @__PURE__ */ draw({ ...skip, turn: true })
export const Shuffle = /* @__PURE__ */ draw({
  line: 'M3.5 7h2.7c1.4 0 2.6.7 3.4 1.8l4.8 6.4a4.2 4.2 0 0 0 3.4 1.8h2.7M3.5 17h2.7c1.4 0 2.6-.7 3.4-1.8M14.4 8.8A4.2 4.2 0 0 1 17.8 7h2.7M18 4.5L20.5 7 18 9.5M18 14.5l2.5 2.5-2.5 2.5',
})
export const Repeat = /* @__PURE__ */ draw({ line: loop })
export const RepeatOne = /* @__PURE__ */ draw({ line: loop + 'M11.2 10.8l1.2-.8v4.5' })
export const Music = /* @__PURE__ */ draw({
  lit: circle(8.5, 17, 3),
  line: 'M11.5 17V4c.5 3.2 5 3.3 5.5 7.5',
})
const speaker =
  'M4 9.8v4.4a1 1 0 0 0 1 1h2.6l4 3.4a.8.8 0 0 0 1.4-.6V6a.8.8 0 0 0-1.4-.6l-4 3.4H5a1 1 0 0 0-1 1z'
export const Sound = /* @__PURE__ */ draw({
  lit: speaker,
  line: 'M16 9.3a4 4 0 0 1 0 5.4M18.4 6.8a7.4 7.4 0 0 1 0 10.4',
})
export const SoundOff = /* @__PURE__ */ draw({
  lit: speaker,
  line: 'M16.5 9.7l4.6 4.6M21.1 9.7l-4.6 4.6',
})
export const Queue = /* @__PURE__ */ draw({
  lit: circle(14, 17.5, 2.4),
  line: 'M4 6.5h10M4 11h7M4 15.5h4.5M16.4 17.5V9l4-1',
})
export const Video = /* @__PURE__ */ draw({
  lit: box(3.5, 6.5, 11.5, 11, 2.5),
  line: 'M15 10.8l5.5-3v8.4l-5.5-3',
})
export const Captions = /* @__PURE__ */ draw({
  lit: box(3.5, 5.5, 17, 13, 3),
  line: 'M7.5 11h4M14 11h2.5M7.5 14.5H10M12.5 14.5h4',
})
