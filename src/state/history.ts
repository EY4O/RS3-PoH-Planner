import { useCallback, useReducer } from 'react'

/**
 * Undo/redo history for an immutable value.
 * - apply(fn): one undo step.
 * - apply(fn, true): part of a gesture (a drag). The value changes at once, but the
 *   step goes into the history only at commit(), as ONE step.
 */
interface State<T> {
  past: T[]
  present: T
  future: T[]
  /** Value at the start of the open gesture, if any. */
  base: T | null
}

type Action<T> =
  | { type: 'apply'; fn: (v: T) => T; transient: boolean }
  | { type: 'commit' }
  | { type: 'cancel' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'reset'; value: T }

const LIMIT = 200

function reducer<T>(s: State<T>, a: Action<T>): State<T> {
  switch (a.type) {
    case 'apply': {
      const next = a.fn(s.present)
      if (next === s.present) return s
      if (a.transient) return { ...s, present: next, base: s.base ?? s.present }
      const before = s.base ?? s.present
      return { past: [...s.past, before].slice(-LIMIT), present: next, future: [], base: null }
    }
    case 'commit':
      if (s.base === null) return s
      if (s.base === s.present) return { ...s, base: null }
      return { past: [...s.past, s.base].slice(-LIMIT), present: s.present, future: [], base: null }
    case 'cancel':
      return s.base !== null ? { ...s, present: s.base, base: null } : s
    case 'undo': {
      // During an open gesture (a drag), undo only stops the gesture: the value goes back to its start.
      if (s.base !== null) return { ...s, present: s.base, base: null }
      if (s.past.length === 0) return s
      return { past: s.past.slice(0, -1), present: s.past[s.past.length - 1], future: [s.present, ...s.future], base: null }
    }
    case 'redo':
      if (s.future.length === 0) return s
      return { past: [...s.past, s.base ?? s.present], present: s.future[0], future: s.future.slice(1), base: null }
    case 'reset':
      return { past: [], present: a.value, future: [], base: null }
  }
}

export function useHistory<T>(initial: () => T) {
  const [state, dispatch] = useReducer(reducer<T>, undefined, () => ({ past: [], present: initial(), future: [], base: null }))
  const apply = useCallback((fn: (v: T) => T, transient = false) => dispatch({ type: 'apply', fn, transient }), [])
  const commit = useCallback(() => dispatch({ type: 'commit' }), [])
  const cancel = useCallback(() => dispatch({ type: 'cancel' }), [])
  const undo = useCallback(() => dispatch({ type: 'undo' }), [])
  const redo = useCallback(() => dispatch({ type: 'redo' }), [])
  const reset = useCallback((value: T) => dispatch({ type: 'reset', value }), [])
  return {
    value: state.present,
    apply,
    commit,
    cancel,
    undo,
    redo,
    reset,
    canUndo: state.past.length > 0 || state.base !== null,
    canRedo: state.future.length > 0,
  }
}

export { reducer as historyReducer }
export type { State as HistoryState }
