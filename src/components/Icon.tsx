import { memo } from 'react'

// The planner's own line icons, drawn on a 24 x 24 grid. The colour is the text colour.
const PATHS = {
  room: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  all: 'M12 12c-2-3-3.6-4.2-5.6-4.2a4.2 4.2 0 0 0 0 8.4c2 0 3.600-1.200 5.600-4.200 2-3 3.600-4.200 5.600-4.200a4.200 4.200 0 0 1 0 8.400c-2 0-3.600-1.200-5.600-4.200z',
  Furnishings: 'M7 11V6a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v5M4 12a2 2 0 0 1 4 0v3h8v-3a2 2 0 0 1 4 0v6H4zM6 18v2M18 18v2',
  Functional: 'M9 5.500l.6-2h2.800l.6 2 1.700.8 1.900-1 2 2-1 1.900.8 1.700 2 .6M9 5.500l-1.700.8-1.900-1-2 2 1 1.900M11 9.500a3 3 0 1 0 0 5M17 13.500v-1.500M17 21.500v-1.500M13 16.750h1.500M19.500 16.750H21M14.200 13.950l1 1M18.800 18.550l1 1M19.800 13.950l-1 1M15.200 18.550l-1 1M17 15a1.750 1.750 0 1 0 0 3.500 1.750 1.750 0 0 0 0-3.500',
  Teleports: 'M12 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 6.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9zM7 21h10',
  Decor: 'M3.500 7h17v13h-17zM12 3l-4 4M12 3l4 4M6.500 17l3.500-4.500 2.500 3 2-2 3 3.500M15.500 10.500h.01',
  Garden: 'M12 21v-9M12 12a3 3 0 1 0-3-3M12 12a3 3 0 1 0 3-3M9 9a3 3 0 0 1 3-3 3 3 0 0 1 3 3M12 18c-1.500-3-4-4-7-4 .5 3 3 5 7 4zM12 18c1-2 3-3 6-3-.5 2.500-3 4-6 3z',
  Lighting: 'M12 2c2.500 3 3.500 4.500 3.500 6.500a3.500 3.500 0 0 1-7 0C8.500 6.500 9.500 5 12 2zM9.500 14h5v7h-5zM7 21h10',
  Trophies: 'M7 4h10v5a5 5 0 0 1-10 0zM7 5.500H4c0 3 1 4.500 3.300 4.800M17 5.500h3c0 3-1 4.500-3.300 4.800M12 14v4M8 21h8M9.500 18h5',
  Misc: 'M5.500 12h.01M12 12h.01M18.500 12h.01',
  star: 'M12 3.500l2.600 5.500 6 .8-4.400 4.200 1.100 6L12 17.100 6.700 20l1.100-6L3.400 9.800l6-.8z',
  chest: 'M4 10V8a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2M4 10h16v10H4zM10 10v4h4v-4M4 14h6M14 14h6',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500L20.500 20.500',
  filter: 'M3.500 5h17l-6.500 7.500V20l-4-2.500v-5z',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  list: 'M4 6h.01M4 12h.01M4 18h.01M8.500 6H20M8.500 12H20M8.500 18H20',
  undo: 'M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11H9',
  redo: 'M16 5l4 4-4 4M20 9H10a5.500 5.500 0 0 0 0 11h5',
  turn: 'M19.500 12a7.500 7.500 0 1 1-2.500-5.600M17.500 2.500v4.200h-4.200',
  copy: 'M8.500 8.500h12v12h-12zM15.500 8.500v-5h-12v12h5',
  trash: 'M4 6.500h16M9 6.500V4h6v2.500M6 6.500l1 14h10l1-14M10 10.500v6M14 10.500v6',
  panel: 'M3.500 4.500h17v15h-17zM9.500 4.500v15',
  info: 'M3.500 4.500h17v15h-17zM14.500 4.500v15',
  camera: 'M3.500 7.500h4l1.500-3h6l1.500 3h4v12h-17zM12 10a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7z',
  walk: 'M13 3.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3zM7.500 12l1.500-3.500 3.500-1 2 3.500 3 1.500M12 8l-1 6 3 3 1 4.500M11 14l-1.500 4-3 3',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM9 14.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z',
  share: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500',
  help: 'M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 17.500h.01',
  home: 'M3.500 11.500L12 4l8.500 7.500M6 9.500V20h12V9.500M10 20v-5.500h4V20',
  lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3',
  close: 'M6 6l12 12M18 6L6 18',
  chevron: 'M6 9.500l6 6 6-6',
  stairs: 'M4 20h4v-4h4v-4h4V8h4',
  door: 'M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M3.500 21h17M14.500 12.500h.01',
} as const

export type IconName = keyof typeof PATHS

export default memo(function Icon({ name, size = 18, fill }: { name: IconName; size?: number; fill?: boolean }) {
  return (
    <svg className="ico" width={size} height={size} viewBox="0 0 24 24" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={name === 'Misc' || name === 'list' ? 2.6 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
})

/** A small stack of gold coins, in front of a price. */
export const Coins = memo(function Coins({ size = 13 }: { size?: number }) {
  return (
    <svg className="coins" width={size} height={size} viewBox="0 0 16 16" aria-hidden focusable="false">
      {[
        [5.5, 12.5],
        [5.5, 9.8],
        [5.5, 7.1],
        [11, 12.9],
        [11, 10.2],
      ].map(([x, y]) => (
        <g key={`${x}${y}`}>
          <ellipse cx={x} cy={y + 1} rx="4.200" ry="1.900" fill="#8a5a10" />
          <ellipse cx={x} cy={y} rx="4.200" ry="1.900" fill="#f0c23c" stroke="#a06c14" strokeWidth="0.500" />
        </g>
      ))}
    </svg>
  )
})
