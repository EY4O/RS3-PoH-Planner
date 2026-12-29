import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, WIKI_CACHE_KEY, clearWikiCache, loadSettings, saveSettings, type Settings } from './settings'

const KEY = 'poh-settings-v1'

function useStorage(init: Record<string, string> = {}) {
  const map = new Map(Object.entries(init))
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  })
  return map
}

afterEach(() => vi.unstubAllGlobals())

describe('loadSettings', () => {
  it('gives the defaults when nothing is stored', () => {
    useStorage()
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('gives the defaults for bad JSON', () => {
    useStorage({ [KEY]: '{not json' })
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('falls back for an unknown theme but keeps the other values', () => {
    useStorage({ [KEY]: JSON.stringify({ theme: 'neon', pictures: false }) })
    const s = loadSettings()
    expect(s.theme).toBe(DEFAULT_SETTINGS.theme)
    expect(s.pieceLook).toBe('initials')
  })

  it('falls back for values of the wrong type', () => {
    useStorage({ [KEY]: JSON.stringify({ theme: 5, pieceLook: 'yes', labels: 0, costOpen: null, wheelTurns: 'no' }) })
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })

  it('moves a player from the old default theme to the new one, one time only', () => {
    useStorage({ [KEY]: JSON.stringify({ theme: 'hearth' }) })
    expect(loadSettings().theme).toBe('runescape')
    useStorage({ [KEY]: JSON.stringify({ theme: 'parchment' }) })
    expect(loadSettings().theme).toBe('parchment')
    saveSettings({ ...DEFAULT_SETTINGS, theme: 'hearth' })
    expect(loadSettings().theme).toBe('hearth')
  })

  it('gives the defaults when the stored value is not an object', () => {
    useStorage({ [KEY]: '"hello"' })
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS)
  })
})

describe('saveSettings', () => {
  it('round trips', () => {
    useStorage()
    const s: Settings = { theme: 'hearth', pieceLook: 'icons', labels: false, costOpen: true, wheelTurns: false }
    saveSettings(s)
    expect(loadSettings()).toEqual(s)
  })

  it('does not throw when storage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked')
      },
    })
    expect(() => saveSettings(DEFAULT_SETTINGS)).not.toThrow()
  })
})

describe('clearWikiCache', () => {
  it('removes the wiki cache key and nothing else', () => {
    const map = useStorage({ [WIKI_CACHE_KEY]: 'x', [KEY]: '{}', other: 'y' })
    clearWikiCache()
    expect([...map.keys()].sort()).toEqual([KEY, 'other'].sort())
  })
})
