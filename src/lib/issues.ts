import { FLOOR_LEVELS, FLOOR_NAMES, FURNITURE_LIMITS, ROOM_LIMITS, limitForLevel } from '../data/rooms'
import { pieceIssues, type SizeOf } from './pieces'
import { placementIssues, type Issue, type Plan, type ShoppingList } from './plan'
import { wallIssues } from './walls'

/** All problems of a plan: room placement, furniture, doorways, and the limits for the level. Errors come first. */
export function planIssues(plan: Plan, sizeOf: SizeOf, list: Pick<ShoppingList, 'roomCount' | 'furnitureCount' | 'requirements'>): Issue[] {
  const out = [...placementIssues(plan), ...pieceIssues(plan, sizeOf), ...wallIssues(plan, sizeOf)]
  const roomLimit = limitForLevel(ROOM_LIMITS, plan.level)
  const furnLimit = limitForLevel(FURNITURE_LIMITS, plan.level)
  if (list.roomCount > 25) out.push({ severity: 'error', ids: [], message: `${list.roomCount} rooms. The game allows 25 rooms at most.` })
  else if (list.roomCount > roomLimit) out.push({ severity: 'warning', ids: [], message: `${list.roomCount} rooms, but level ${plan.level} allows ${roomLimit}.` })
  if (list.furnitureCount > 500) out.push({ severity: 'error', ids: [], message: `${list.furnitureCount} furniture pieces. The game allows 500 at most.` })
  else if (list.furnitureCount > furnLimit) out.push({ severity: 'warning', ids: [], message: `${list.furnitureCount} furniture pieces, but level ${plan.level} allows ${furnLimit}.` })
  for (const f of [1, 2]) {
    const ids = plan.rooms.filter((r) => r.floor === f).map((r) => r.id)
    if (ids.length && plan.level < FLOOR_LEVELS[f]) out.push({ severity: 'warning', ids, floor: f, message: `The ${FLOOR_NAMES[f].toLowerCase()} needs level ${FLOOR_LEVELS[f]}.` })
  }
  const tooHigh = list.requirements.filter((r) => r.level > plan.level && Number.isFinite(r.level))
  if (tooHigh.length) out.push({ severity: 'warning', ids: [], message: `${tooHigh.length} thing(s) need a level above ${plan.level}. Highest: ${tooHigh[0].level} (${tooHigh[0].reason}).` })
  return out.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1))
}
