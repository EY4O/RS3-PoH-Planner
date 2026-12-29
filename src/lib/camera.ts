import { PLOT_SIZE } from '../data/rooms'
import type { Rotation } from './plan'

export interface Camera {
  cx: number
  cy: number
  /** Screen pixels per tile. */
  s: number
}

export type Placing = { kind: 'room'; type: string; rot: Rotation; /** Make stairs in the new room. */ stairs?: boolean } | { kind: 'piece'; name: string; rot: Rotation } | null

export const DRAG_TYPE = 'application/x-poh-item'

export const MIN_S = 4
export const MAX_S = 120

export function fitCamera(w: number, h: number): Camera {
  return { cx: PLOT_SIZE / 2, cy: PLOT_SIZE / 2, s: Math.max(MIN_S, Math.min(w, h) / (PLOT_SIZE + 3)) }
}

export function zoomCamera(c: Camera, factor: number, px = c.cx, py = c.cy): Camera {
  const s = Math.max(MIN_S, Math.min(MAX_S, c.s * factor))
  const k = c.s / s
  return { s, cx: px - (px - c.cx) * k, cy: py - (py - c.cy) * k }
}

