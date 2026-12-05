import { newId, starterPlan, sanitizePlan, type Plan } from './plan'

// Saved plans in the browser. One is "current"; each has its own undo history while open.

export interface SavedPlan {
  id: string
  updated: number
  plan: Plan
}

export interface Library {
  current: string
  plans: SavedPlan[]
}

const KEY = 'poh-library-v1'
const OLD_KEY = 'poh-plan-v1'

export function loadLibrary(): Library {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null') as Library | null
    if (raw && Array.isArray(raw.plans) && raw.plans.length) {
      const plans = raw.plans
        .map((p) => ({ id: String(p.id), updated: Number(p.updated) || 0, plan: sanitizePlan(p.plan) }))
        .filter((p): p is SavedPlan => !!p.plan)
      if (plans.length) return { current: plans.some((p) => p.id === raw.current) ? raw.current : plans[0].id, plans }
    }
  } catch {
    // fall through
  }
  let first = starterPlan()
  try {
    const old = sanitizePlan(JSON.parse(localStorage.getItem(OLD_KEY) || 'null'))
    if (old) first = old
  } catch {
    // ignore
  }
  const id = newId()
  return { current: id, plans: [{ id, updated: Date.now(), plan: first }] }
}

export function saveLibrary(lib: Library) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lib))
  } catch {
    // Storage full or blocked.
  }
}

export function currentPlan(lib: Library): Plan {
  return (lib.plans.find((p) => p.id === lib.current) ?? lib.plans[0]).plan
}

export function putPlan(lib: Library, id: string, plan: Plan): Library {
  const exists = lib.plans.some((p) => p.id === id)
  const entry = { id, updated: Date.now(), plan }
  return { ...lib, plans: exists ? lib.plans.map((p) => (p.id === id ? entry : p)) : [...lib.plans, entry] }
}

export function addPlan(lib: Library, plan: Plan): { lib: Library; id: string } {
  const id = newId()
  return { lib: { current: id, plans: [...lib.plans, { id, updated: Date.now(), plan }] }, id }
}

export function removePlan(lib: Library, id: string): Library {
  const plans = lib.plans.filter((p) => p.id !== id)
  if (plans.length === 0) {
    const nid = newId()
    return { current: nid, plans: [{ id: nid, updated: Date.now(), plan: starterPlan() }] }
  }
  return { current: lib.current === id ? plans[0].id : lib.current, plans }
}
