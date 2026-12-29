// Player settings, saved in the browser.

export type ThemeId = 'runescape' | 'hearth' | 'parchment' | 'midnight' | 'blueprint' | 'contrast'

export interface Theme {
  id: ThemeId
  name: string
  about: string
  /** Background, panel, accent and plot colours, for the swatch. */
  swatch: [string, string, string, string]
}

export const THEMES: Theme[] = [
  { id: 'runescape', name: 'RuneScape', about: 'Dark panels with gold frames, like the build mode of the game. The default.', swatch: ['#12100d', '#2a2520', '#c9a052', '#5c7a26'] },
  { id: 'hearth', name: 'Hearth', about: 'Warm wood and gold, with flat panels.', swatch: ['#13110d', '#26201a', '#e0b351', '#1b2a17'] },
  { id: 'parchment', name: 'Parchment', about: 'A light theme, like a paper plan.', swatch: ['#efe6d2', '#ebe0c8', '#9a6a12', '#d9e3c4'] },
  { id: 'midnight', name: 'Midnight', about: 'Cool blue-grey with a cyan accent.', swatch: ['#0d1117', '#1c2430', '#5ec8e5', '#101a24'] },
  { id: 'blueprint', name: 'Blueprint', about: 'White lines on architect blue.', swatch: ['#0f2a4a', '#1a4170', '#ffffff', '#144a86'] },
  { id: 'contrast', name: 'High contrast', about: 'Black, white and yellow, for the clearest view.', swatch: ['#000000', '#111111', '#ffe600', '#0a0a0a'] },
]

/** Themes that are drawings on paper: the plot has flat colours there, not painted grass and floors. */
export const FLAT_THEMES = new Set<ThemeId>(['parchment', 'blueprint', 'contrast'])

/** How furniture looks on the 2D plan: seen from above, the small wiki pictures, or initials. */
export type PieceLook = 'top' | 'icons' | 'initials'

export interface Settings {
  theme: ThemeId
  pieceLook: PieceLook
  /** Show room names on the plot. */
  labels: boolean
  /** Open the cost panel when the planner starts. */
  costOpen: boolean
  /** The wheel turns the item in the hand, as in the game (Alt + wheel zooms). */
  wheelTurns: boolean
}

export const DEFAULT_SETTINGS: Settings = { theme: 'runescape', pieceLook: 'top', labels: true, costOpen: false, wheelTurns: true }

const KEY = 'poh-settings-v1'
/** Version of the stored settings. 2: the RuneScape theme is the default. */
const VERSION = 2
/** Key of the wiki data that the browser keeps (see lib/data.ts). */
export const WIKI_CACHE_KEY = 'poh-wiki-cache-v1'

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as (Partial<Settings> & { v?: number; pictures?: boolean }) | null
    if (!raw || typeof raw !== 'object') return DEFAULT_SETTINGS
    const flag = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d)
    // Before version 2, Hearth was the default and was stored for each player: they get the new default one time.
    const old = (raw.v ?? 1) < 2
    const theme = THEMES.some((t) => t.id === raw.theme) && !(old && raw.theme === 'hearth') ? (raw.theme as ThemeId) : DEFAULT_SETTINGS.theme
    return {
      theme,
      pieceLook: raw.pieceLook === 'top' || raw.pieceLook === 'icons' || raw.pieceLook === 'initials' ? raw.pieceLook : raw.pictures === false ? 'initials' : DEFAULT_SETTINGS.pieceLook,
      labels: flag(raw.labels, DEFAULT_SETTINGS.labels),
      costOpen: flag(raw.costOpen, DEFAULT_SETTINGS.costOpen),
      wheelTurns: flag(raw.wheelTurns, DEFAULT_SETTINGS.wheelTurns),
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...s, v: VERSION }))
  } catch {
    // Storage full or blocked.
  }
}

/** Remove the wiki data saved in this browser, so the next start loads it fresh. */
export function clearWikiCache() {
  try {
    localStorage.removeItem(WIKI_CACHE_KEY)
  } catch {
    // ignore
  }
}
