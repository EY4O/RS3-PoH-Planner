// Player settings, saved in the browser.

export type ThemeId = 'hearth' | 'parchment' | 'midnight' | 'blueprint' | 'contrast'

export interface Theme {
  id: ThemeId
  name: string
  about: string
  /** Background, panel, accent and plot colours, for the swatch. */
  swatch: [string, string, string, string]
}

export const THEMES: Theme[] = [
  { id: 'hearth', name: 'Hearth', about: 'Warm wood and gold. The default.', swatch: ['#13110d', '#26201a', '#e0b351', '#1b2a17'] },
  { id: 'parchment', name: 'Parchment', about: 'A light theme, like a paper plan.', swatch: ['#efe6d2', '#ebe0c8', '#9a6a12', '#d9e3c4'] },
  { id: 'midnight', name: 'Midnight', about: 'Cool blue-grey with a cyan accent.', swatch: ['#0d1117', '#1c2430', '#5ec8e5', '#101a24'] },
  { id: 'blueprint', name: 'Blueprint', about: 'White lines on architect blue.', swatch: ['#0f2a4a', '#1a4170', '#ffffff', '#144a86'] },
  { id: 'contrast', name: 'High contrast', about: 'Black, white and yellow, for the clearest view.', swatch: ['#000000', '#111111', '#ffe600', '#0a0a0a'] },
]

export interface Settings {
  theme: ThemeId
  /** Show the wiki picture on each furniture piece (off = initials). */
  pictures: boolean
  /** Show room names on the plot. */
  labels: boolean
  /** Open the cost panel when the planner starts. */
  costOpen: boolean
}

export const DEFAULT_SETTINGS: Settings = { theme: 'hearth', pictures: true, labels: true, costOpen: false }

const KEY = 'poh-settings-v1'
/** Key of the wiki data that the browser keeps (see lib/data.ts). */
export const WIKI_CACHE_KEY = 'poh-wiki-cache-v1'

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Partial<Settings> | null
    if (!raw || typeof raw !== 'object') return DEFAULT_SETTINGS
    return {
      theme: THEMES.some((t) => t.id === raw.theme) ? (raw.theme as ThemeId) : DEFAULT_SETTINGS.theme,
      pictures: typeof raw.pictures === 'boolean' ? raw.pictures : DEFAULT_SETTINGS.pictures,
      labels: typeof raw.labels === 'boolean' ? raw.labels : DEFAULT_SETTINGS.labels,
      costOpen: typeof raw.costOpen === 'boolean' ? raw.costOpen : DEFAULT_SETTINGS.costOpen,
    }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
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
