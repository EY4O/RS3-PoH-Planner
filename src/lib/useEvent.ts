import { useCallback, useLayoutEffect, useRef } from 'react'

/**
 * A callback that never changes identity but always runs the newest function.
 * Use it for handlers that go to memo'd components, so those do not render again
 * each time the parent renders.
 */
export function useEvent<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const ref = useRef(fn)
  useLayoutEffect(() => {
    ref.current = fn
  })
  return useCallback((...args: A) => ref.current(...args), [])
}
