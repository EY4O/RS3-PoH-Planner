import { afterEach, describe, expect, it, vi } from 'vitest'
import { LIBRARY_KEY, addPlan, loadLibrary, mergeLibraries, putPlan, removePlan, saveLibrary, type Library, type SavedPlan } from './library'
import { emptyPlan, type PlacedRoom, type Plan } from './plan'

function fakeStorage(init: Record<string, string> = {}) {
  const map = new Map(Object.entries(init))
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  }
}
const useStorage = (init: Record<string, string> = {}) => {
  const s = fakeStorage(init)
  vi.stubGlobal('localStorage', s)
  return s
}

const named = (name: string): Plan => ({ ...emptyPlan(), name })
const room = (id: string): PlacedRoom => ({ id, type: 'square', floor: 0, x: 8, y: 8, rot: 0, stairs: false, floorStyle: 'wood' })
const saved = (id: string, updated: number, name = id): SavedPlan => ({ id, updated, plan: named(name) })
const lib = (current: string, ...plans: SavedPlan[]): Library => ({ current, plans })

afterEach(() => vi.unstubAllGlobals())

describe('loadLibrary', () => {
  it('gives one starter plan when storage is empty', () => {
    useStorage()
    const l = loadLibrary()
    expect(l.plans).toHaveLength(1)
    expect(l.plans[0].plan.rooms).toHaveLength(1)
    expect(l.current).toBe(l.plans[0].id)
  })

  it('loads a stored library', () => {
    useStorage({ [LIBRARY_KEY]: JSON.stringify(lib('b', saved('a', 1, 'Alpha'), saved('b', 2, 'Beta'))) })
    const l = loadLibrary()
    expect(l.plans.map((p) => p.plan.name)).toEqual(['Alpha', 'Beta'])
    expect(l.current).toBe('b')
  })

  it('drops entries whose plan is not valid', () => {
    const bad = { id: 'x', updated: 1, plan: 'junk' }
    useStorage({ [LIBRARY_KEY]: JSON.stringify({ current: 'a', plans: [saved('a', 1), bad] }) })
    expect(loadLibrary().plans.map((p) => p.id)).toEqual(['a'])
  })

  // Source looks wrong: one null entry throws inside readStored, so every good plan is ignored (starter plan shown).
  it('drops a null entry and keeps the good plans', () => {
    useStorage({ [LIBRARY_KEY]: JSON.stringify({ current: 'a', plans: [null, saved('a', 1, 'Keep me')] }) })
    expect(loadLibrary().plans.map((p) => p.plan.name)).toEqual(['Keep me'])
  })

  it('uses the first plan when current names a missing id', () => {
    useStorage({ [LIBRARY_KEY]: JSON.stringify(lib('gone', saved('a', 1), saved('b', 2))) })
    expect(loadLibrary().current).toBe('a')
  })

  it('migrates the old single-plan key when there is no library', () => {
    useStorage({ 'poh-plan-v1': JSON.stringify(named('Old house')) })
    const l = loadLibrary()
    expect(l.plans).toHaveLength(1)
    expect(l.plans[0].plan.name).toBe('Old house')
  })
})

describe('putPlan, addPlan, removePlan', () => {
  it('putPlan returns the same library when the plan object is unchanged', () => {
    const l = lib('a', saved('a', 1))
    expect(putPlan(l, 'a', l.plans[0].plan)).toBe(l)
  })

  it('putPlan replaces a known plan and appends an unknown id', () => {
    const l = lib('a', saved('a', 1), saved('b', 1))
    const next = named('new')
    const replaced = putPlan(l, 'b', next)
    expect(replaced.plans.map((p) => p.id)).toEqual(['a', 'b'])
    expect(replaced.plans[1].plan).toBe(next)
    const appended = putPlan(l, 'c', next)
    expect(appended.plans.map((p) => p.id)).toEqual(['a', 'b', 'c'])
  })

  it('addPlan appends the plan and makes it current', () => {
    const l = lib('a', saved('a', 1))
    const r = addPlan(l, named('second'))
    expect(r.lib.plans).toHaveLength(2)
    expect(r.lib.current).toBe(r.id)
    expect(r.lib.plans[1].plan.name).toBe('second')
  })

  it('removePlan on the last plan gives a new starter plan', () => {
    const l = lib('rm-only', saved('rm-only', 1))
    const r = removePlan(l, 'rm-only')
    expect(r.plans).toHaveLength(1)
    expect(r.plans[0].id).not.toBe('rm-only')
    expect(r.current).toBe(r.plans[0].id)
    expect(r.plans[0].plan.rooms).toHaveLength(1)
  })

  it('removePlan on the current plan picks another one', () => {
    const l = lib('rm-a', saved('rm-a', 1), saved('rm-b', 2))
    const r = removePlan(l, 'rm-a')
    expect(r.plans.map((p) => p.id)).toEqual(['rm-b'])
    expect(r.current).toBe('rm-b')
  })

  it('removePlan keeps current when another plan goes', () => {
    const l = lib('rm2-a', saved('rm2-a', 1), saved('rm2-b', 2))
    expect(removePlan(l, 'rm2-b').current).toBe('rm2-a')
  })
})

describe('mergeLibraries', () => {
  it('returns the same object when there is no stored library', () => {
    const l = lib('a', saved('a', 1))
    expect(mergeLibraries(l, null)).toBe(l)
  })

  it('keeps a stored plan that this tab does not have', () => {
    const mine = lib('a', saved('a', 1))
    const out = mergeLibraries(mine, lib('a', saved('a', 1), saved('other-tab', 5)))
    expect(out.plans.map((p) => p.id)).toEqual(['a', 'other-tab'])
    expect(out.current).toBe('a')
  })

  it('takes the newer stored plan for a shared id', () => {
    const mine = lib('a', saved('a', 1), saved('b', 1, 'mine'))
    const out = mergeLibraries(mine, lib('a', saved('b', 9, 'theirs')))
    expect(out.plans.find((p) => p.id === 'b')?.plan.name).toBe('theirs')
  })

  it('keeps this tab plan when it is newer', () => {
    const mine = lib('a', saved('a', 1), saved('b', 9, 'mine'))
    const out = mergeLibraries(mine, lib('a', saved('b', 2, 'theirs')))
    expect(out.plans.find((p) => p.id === 'b')?.plan.name).toBe('mine')
  })

  it('the current plan of this tab always wins, even when the stored one is newer', () => {
    const mine = lib('a', saved('a', 1, 'mine'))
    const out = mergeLibraries(mine, lib('a', saved('a', 99, 'theirs')))
    expect(out.plans[0].plan.name).toBe('mine')
  })

  it('returns the same object when nothing changes', () => {
    const mine = lib('a', saved('a', 5), saved('b', 5))
    expect(mergeLibraries(mine, lib('a', saved('a', 5), saved('b', 3)))).toBe(mine)
  })
})

describe('saveLibrary', () => {
  it('writes the merged library to storage', () => {
    const s = useStorage({ [LIBRARY_KEY]: JSON.stringify(lib('a', saved('a', 1), saved('sv-other', 5))) })
    const r = saveLibrary(lib('a', saved('a', 2, 'changed')))
    expect(r.ok).toBe(true)
    expect(r.lib.plans.map((p) => p.id)).toEqual(['a', 'sv-other'])
    const written = JSON.parse(s.map.get(LIBRARY_KEY)!) as Library
    expect(written.plans.map((p) => p.id)).toEqual(['a', 'sv-other'])
    expect(written.plans[0].plan.name).toBe('changed')
  })

  it('returns ok false when setItem throws', () => {
    const s = useStorage()
    s.setItem = () => {
      throw new Error('quota')
    }
    const l = lib('a', saved('a', 1))
    const r = saveLibrary(l)
    expect(r.ok).toBe(false)
    expect(r.lib.plans).toHaveLength(1)
  })

  it('does not bring back a plan that this tab removed', () => {
    const start = lib('sv2-a', saved('sv2-a', 1), saved('sv2-b', 1))
    const s = useStorage({ [LIBRARY_KEY]: JSON.stringify(start) })
    const after = removePlan(start, 'sv2-b')
    const r = saveLibrary(after)
    expect(r.lib.plans.map((p) => p.id)).toEqual(['sv2-a'])
    expect((JSON.parse(s.map.get(LIBRARY_KEY)!) as Library).plans.map((p) => p.id)).toEqual(['sv2-a'])
  })

  it('round trips rooms through storage', () => {
    useStorage()
    const p: Plan = { ...emptyPlan(), rooms: [room('r1')] }
    saveLibrary(lib('a', { id: 'a', updated: 1, plan: p }))
    expect(loadLibrary().plans[0].plan.rooms[0].id).toBe('r1')
  })
})
