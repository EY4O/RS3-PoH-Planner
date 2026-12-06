import { describe, expect, it } from 'vitest'
import { historyReducer, type HistoryState } from './history'

type S = HistoryState<number>
type A = Parameters<typeof historyReducer<number>>[1]

const start = (present = 0): S => ({ past: [], present, future: [], base: null })
const add = (n: number, transient = false): A => ({ type: 'apply', fn: (v) => v + n, transient })
const run = (s: S, ...actions: A[]): S => actions.reduce((acc, a) => historyReducer(acc, a), s)

describe('historyReducer', () => {
  it('applies a change as one undo step', () => {
    const s = run(start(), add(1), add(1))
    expect(s.present).toBe(2)
    expect(s.past).toEqual([0, 1])
  })

  it('undoes and redoes', () => {
    const s = run(start(), add(1), add(1), { type: 'undo' })
    expect(s.present).toBe(1)
    expect(s.future).toEqual([2])
    expect(run(s, { type: 'redo' }).present).toBe(2)
  })

  it('a new change clears the redo stack', () => {
    const s = run(start(), add(1), { type: 'undo' }, add(5))
    expect(s.present).toBe(5)
    expect(s.future).toEqual([])
  })

  it('a no-op apply adds no step and keeps the redo stack', () => {
    const s = run(start(), add(1), { type: 'undo' })
    const same = historyReducer(s, { type: 'apply', fn: (v) => v, transient: false })
    expect(same).toBe(s)
    expect(same.future).toEqual([1])
  })

  it('undo and redo with nothing to do change nothing', () => {
    const s = start(3)
    expect(historyReducer(s, { type: 'undo' })).toBe(s)
    expect(historyReducer(s, { type: 'redo' })).toBe(s)
  })

  it('a transient gesture becomes ONE step at commit', () => {
    let s = run(start(), add(1, true), add(1, true), add(1, true))
    expect(s.present).toBe(3)
    expect(s.past).toEqual([])
    expect(s.base).toBe(0)
    s = run(s, { type: 'commit' })
    expect(s.past).toEqual([0])
    expect(s.base).toBeNull()
    expect(run(s, { type: 'undo' }).present).toBe(0)
  })

  it('commit with no change in the gesture adds no step', () => {
    const s = run(start(), add(1, true), add(-1, true), { type: 'commit' })
    expect(s.past).toEqual([])
    expect(s.base).toBeNull()
  })

  it('cancel restores the value from before the gesture', () => {
    const s = run(start(), add(1), add(10, true), add(10, true), { type: 'cancel' })
    expect(s.present).toBe(1)
    expect(s.base).toBeNull()
    expect(s.past).toEqual([0])
  })

  it('undo during an open gesture returns to the base', () => {
    const s = run(start(), add(1, true), add(1, true), { type: 'undo' })
    expect(s.present).toBe(0)
    expect(s.base).toBeNull()
  })

  // Source looks wrong: with an older step in the history, undo mid-gesture jumps back past the base.
  it('undo during an open gesture returns to the base when older steps exist', () => {
    const s = run(start(), add(1), add(5, true), { type: 'undo' })
    expect(s.present).toBe(1)
  })

  it('caps the history at 200 steps', () => {
    let s = start()
    for (let i = 0; i < 250; i++) s = run(s, add(1))
    expect(s.past).toHaveLength(200)
    expect(s.past[0]).toBe(50)
    expect(s.present).toBe(250)
  })

  it('reset clears both stacks and any open gesture', () => {
    const s = run(start(), add(1), add(1), { type: 'undo' }, add(7, true), { type: 'reset', value: 42 })
    expect(s).toEqual({ past: [], present: 42, future: [], base: null })
  })
})
