// House styles from the RuneScape Wiki "Player-owned house" page (CC BY-NC-SA 3.0).
// The colours are the planner's own: they follow the look of each style in the game.

export type WallFace = 'planks' | 'timber' | 'brick' | 'logs'
export type RoofFace = 'thatch' | 'tiles' | 'boards'

export interface HouseStyle {
  id: string
  name: string
  /** Coins that the estate agent asks for (0 for the style that each house starts with). */
  price: number
  /** What you need, or how you get it, if it is not only coins. */
  note?: string
  /** Outside walls: the ground floor and the floors above it. */
  ground: WallFace | 'stone'
  upper: WallFace
  wall: number
  /** Stone of the lower wall. */
  stone: number
  timber: number
  roof: RoofFace
  roofColour: number
  /** Inside walls: plaster above, panels below. */
  plaster: number
  panel: number
  trim: number
  /** Light in the windows by day (Gothic Manor has lit windows). */
  litWindows?: boolean
}

export const DEFAULT_HOUSE_STYLE = 'basic-wood'

export const HOUSE_STYLES: HouseStyle[] = [
  { id: 'basic-wood', name: 'Basic Wood', price: 0, note: 'The style that each house starts with', ground: 'planks', upper: 'planks', wall: 0x5a3f27, stone: 0x85868c, timber: 0x7a5430, roof: 'thatch', roofColour: 0xb8935c, plaster: 0xcdb692, panel: 0x4f2f27, trim: 0x8f5a33 },
  { id: 'basic-stone', name: 'Basic Stone', price: 5_000, ground: 'stone', upper: 'timber', wall: 0xeadbb8, stone: 0xb9bcb8, timber: 0x94622f, roof: 'tiles', roofColour: 0x8a423a, plaster: 0xdcc8a0, panel: 0x5e372b, trim: 0xa8683a },
  { id: 'fancy-stone', name: 'Fancy Stone', price: 25_000, note: 'Members only', ground: 'brick', upper: 'brick', wall: 0xd8d2cb, stone: 0xc4bfba, timber: 0xb4aca4, roof: 'tiles', roofColour: 0x40608f, plaster: 0xe2dbcf, panel: 0x6f7686, trim: 0xb09a80 },
  { id: 'dark-stone', name: 'Dark Stone', price: 25_000, note: 'Members only. Needs the quest Love Story', ground: 'stone', upper: 'timber', wall: 0xd8c8a6, stone: 0x565f66, timber: 0x643527, roof: 'tiles', roofColour: 0x414a59, plaster: 0xc2b294, panel: 0x3d2b2c, trim: 0x6b3b2a },
  { id: 'fremennik-wood', name: 'Fremennik Wood', price: 10_000, note: 'Members only', ground: 'logs', upper: 'logs', wall: 0xa99768, stone: 0x8c8c84, timber: 0x8d7a50, roof: 'boards', roofColour: 0xc0aa72, plaster: 0xc4ad7e, panel: 0x6b5534, trim: 0x957a4a },
  { id: 'gothic-manor', name: 'Gothic Manor', price: 0, note: '600 RuneCoins in the Marketplace', ground: 'brick', upper: 'brick', wall: 0x57504a, stone: 0x45413d, timber: 0x6f4b33, roof: 'tiles', roofColour: 0x44484b, plaster: 0x7d7068, panel: 0x2e2325, trim: 0x5e3d2c, litWindows: true },
]

export const HOUSE_STYLE_BY_ID: Record<string, HouseStyle> = Object.fromEntries(HOUSE_STYLES.map((s) => [s.id, s]))

export const houseStyle = (id: string | undefined): HouseStyle => HOUSE_STYLE_BY_ID[id ?? ''] ?? HOUSE_STYLE_BY_ID[DEFAULT_HOUSE_STYLE]
