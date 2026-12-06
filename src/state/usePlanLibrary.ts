import { useCallback, useEffect, useRef, useState } from 'react'
import { buildTemplate, TEMPLATES } from '../data/templates'
import { downloadFile, fileBase } from '../lib/download'
import { addPlan, currentPlan, LIBRARY_KEY, loadLibrary, putPlan, readStored, removePlan, saveLibrary, type Library } from '../lib/library'
import { sanitizePlan, starterPlan, type Plan } from '../lib/plan'
import { decodeShare, encodeShare } from '../lib/share'
import { useHistory } from './history'

const SAVE_DELAY = 400

/**
 * The saved plans and the plan that is open, with its undo history.
 * `toast` and `onOpened` must be stable functions. `onOpened` runs when a different plan opens.
 */
export function usePlanLibrary(toast: (text: string) => void, onOpened: () => void) {
  const [lib, setLib] = useState<Library>(loadLibrary)
  const [planId, setPlanId] = useState(lib.current)
  const hist = useHistory<Plan>(() => currentPlan(lib))
  const plan = hist.value
  const { reset } = hist

  const libRef = useRef(lib)
  const warned = useRef(false)
  /** Write a library to the browser storage. The stored library can also have plans from a second tab. */
  const store = useCallback(
    (next: Library) => {
      const res = saveLibrary(next)
      libRef.current = res.lib
      setLib(res.lib)
      if (!res.ok && !warned.current) {
        warned.current = true
        toast('The browser did not save your plan (storage is full or blocked). Export it to a file to keep it.')
      }
      return res.lib
    },
    [toast],
  )

  // Save after a short pause (not on every drag step), and at once when the page goes away.
  const pending = useRef<(() => void) | null>(null)
  useEffect(() => {
    const run = () => {
      pending.current = null
      const cur = libRef.current
      const next = putPlan(cur, planId, plan)
      if (next === cur && cur.current === planId) return
      store({ ...next, current: planId })
    }
    pending.current = run
    const t = setTimeout(run, SAVE_DELAY)
    return () => clearTimeout(t)
  }, [plan, planId, store])
  useEffect(() => {
    const flush = () => pending.current?.()
    const onHide = () => document.visibilityState === 'hidden' && flush()
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [])

  // A second tab saved: show its plans in the menu. The plan that is open here stays as it is here.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== LIBRARY_KEY) return
      const stored = readStored()
      if (!stored) return
      const cur = libRef.current
      const mine = cur.plans.find((p) => p.id === cur.current)
      const plans = stored.plans.map((p) => (mine && p.id === mine.id ? mine : p))
      if (mine && !plans.includes(mine)) plans.push(mine)
      const next = { current: cur.current, plans }
      libRef.current = next
      setLib(next)
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const openPlan = useCallback(
    (id: string, l: Library) => {
      const entry = l.plans.find((p) => p.id === id) ?? l.plans[0]
      store({ ...l, current: entry.id })
      setPlanId(entry.id)
      reset(entry.plan)
      onOpened()
    },
    [store, reset, onOpened],
  )

  // A share link opens as a NEW plan in the library. Then the link is removed from the address bar,
  // so a refresh does not load it again and your saved plans stay safe.
  useEffect(() => {
    const m = location.hash.match(/plan=([^&]+)/)
    if (!m) return
    let stop = false
    decodeShare(m[1]).then((p) => {
      if (stop) return
      history.replaceState(null, '', location.pathname + location.search)
      if (!p) return toast('This share link is not valid.')
      const res = addPlan(libRef.current, { ...p, name: `${p.name} (shared)` })
      openPlan(res.id, res.lib)
      toast('The shared plan opened as a new plan. Your other plans are safe.')
    })
    return () => {
      stop = true
    }
  }, [openPlan, toast])

  /** The library with the open plan as it is now (the timed save can be a moment behind). */
  const withCurrent = () => putPlan(libRef.current, planId, plan)

  const switchPlan = (id: string) => openPlan(id, withCurrent())
  const newPlan = (templateId: string | null) => {
    const t = TEMPLATES.find((x) => x.id === templateId)
    const p = t ? buildTemplate(t) : { ...starterPlan(), level: plan.level }
    const res = addPlan(withCurrent(), p)
    openPlan(res.id, res.lib)
    toast(t ? `New plan from the “${t.name}” template.` : 'New plan: one Square room and the house portal.')
  }
  const duplicatePlan = () => {
    const res = addPlan(withCurrent(), { ...plan, name: `${plan.name} (copy)` })
    openPlan(res.id, res.lib)
    toast('Plan copied.')
  }
  const deletePlan = () => {
    if (!confirm(`Delete the plan “${plan.name}”? You cannot undo this.`)) return
    const next = removePlan(libRef.current, planId)
    openPlan(next.current, next)
  }
  const exportPlan = () => downloadFile(`${fileBase(plan.name)}.poh.json`, JSON.stringify(plan, null, 2), 'application/json')
  const importPlan = () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,application/json'
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      try {
        const p = sanitizePlan(JSON.parse(await file.text()))
        if (!p) throw new Error()
        const res = addPlan(withCurrent(), p)
        openPlan(res.id, res.lib)
        toast('Plan imported as a new plan.')
      } catch {
        toast('This file is not a valid plan.')
      }
    }
    input.click()
  }
  const share = async () => {
    const url = `${location.origin}${location.pathname}#plan=${await encodeShare(plan)}`
    try {
      await navigator.clipboard.writeText(url)
      toast(`Share link copied (${url.length} characters).`)
    } catch {
      prompt('Copy this link:', url)
    }
  }

  return { lib, planId, plan, hist, switchPlan, newPlan, duplicatePlan, deletePlan, exportPlan, importPlan, share }
}
