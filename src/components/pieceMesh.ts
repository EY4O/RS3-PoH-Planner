// One furniture piece as a 3D object: the drawn shape, or the game model when this PC has it.
// The 3D view and the pictures from above (topDown.ts) both use it.
import * as THREE from 'three'
import { formerName } from '../data/renames'
import type { Footprint } from '../data/sizes'
import { applyMeasured, furnitureLook, shade, type Kind, type MeasuredRow } from '../lib/furnitureLook'
import type { ModelIndex } from '../lib/gameModels'
import { rugPicture, wallPicture } from '../lib/pictures'
import { addFlame, buildFurniture, SHARED_GEOMETRY, type MatFn } from './furniture3d'
import { WALL_IN } from './houseMesh'
import { SURFACE } from '../lib/modelSurface'
import { modelGeometry, type ModelGeometry } from './modelGeometry'
import { glassMaterial, pictureMaterial } from './pictureMaterial'

export type Looks = Record<string, MeasuredRow>

/** Measured sizes and colours of the furniture (public/data/looks.json). Loaded one time. */
let looksRequest: Promise<Looks> | null = null
export function loadLooks(): Promise<Looks> {
  looksRequest ??= fetch(`${import.meta.env.BASE_URL}data/looks.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ looks?: Looks }>) : null))
    .then((d) => d?.looks ?? {})
    .catch(() => ({}))
  return looksRequest
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/**
 * Scale and move a drawn shape so that it fills the box of the game model ([x0, x1, y0, y1, z0, z1] in tiles).
 * A floor piece keeps its bottom on the floor. An axis where the model is flat (a rug) is not changed.
 */
export function fitToBox(g: THREE.Group, box: number[], onFloor: boolean) {
  g.updateMatrixWorld(true)
  const drawn = new THREE.Box3()
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) drawn.expandByObject(o)
  })
  if (drawn.isEmpty()) return
  const lo = drawn.min.toArray()
  const hi = drawn.max.toArray()
  const scale = [1, 1, 1]
  const move = [0, 0, 0]
  for (let a = 0; a < 3; a++) {
    const from = a === 1 && onFloor ? Math.max(0, box[2]) : box[a * 2]
    const want = box[a * 2 + 1] - from
    const have = hi[a] - lo[a]
    if (want < 0.04 || have < 0.02) continue
    scale[a] = clamp(want / have, 0.3, 4)
    // The centre of the shape goes to the centre of the box. The bottom of a floor piece stays on the floor.
    move[a] = a === 1 && onFloor ? from - lo[a] * scale[a] : (from + box[a * 2 + 1]) / 2 - ((lo[a] + hi[a]) / 2) * scale[a]
  }
  g.scale.set(scale[0], scale[1], scale[2])
  g.position.set(move[0], move[1], move[2])
  // A glow is a round picture: it must stay round when the shape is made wider or higher.
  const mean = Math.cbrt(scale[0] * scale[1] * scale[2])
  g.traverse((o) => {
    if (o instanceof THREE.Sprite) o.scale.set((o.scale.x * mean) / scale[0], (o.scale.y * mean) / scale[1], 1)
  })
}

/** These kinds also keep the bright parts of the drawn shape: the export has a hole there. */
const FIELD = new Set<Kind>(['portal', 'houseportal', 'nexus', 'fireplace', 'campfire', 'brazier'])

const PLANE = new THREE.PlaneGeometry(1, 1)
const ROUND = new THREE.CircleGeometry(0.5, 48)
const BOX = new THREE.BoxGeometry(1, 1, 1)
const DISC = new THREE.CylinderGeometry(0.5, 0.5, 1, 48)
SHARED_GEOMETRY.add(PLANE).add(ROUND).add(BOX).add(DISC)

/** A rug: its picture on the floor. The pictures are drawn upright, so a rug that is wide gets a turned picture. */
function drawnRug(name: string, w: number, d: number): THREE.Group | null {
  const picture = rugPicture(name)
  if (!picture) return null
  const g = new THREE.Group()
  const turn = w > d * 1.05 && !/semicircular/i.test(name)
  const mesh = new THREE.Mesh(PLANE, pictureMaterial(picture, name, turn ? d / w : w / d))
  mesh.rotation.set(-Math.PI / 2, 0, turn ? Math.PI / 2 : 0)
  mesh.scale.set(turn ? d : w, turn ? w : d, 1)
  mesh.position.y = 0.024
  return g.add(mesh)
}

/** A painting, a sign, a web or the dartboard, drawn by the planner. The wall is at -z, or at the west side for a free sign. */
function drawnPicture(name: string, box: number[] | undefined, frame: number, onWall: boolean, depth: number, mat: MatFn): THREE.Group | null {
  const picture = wallPicture(name)
  if (!picture) return null
  const g = new THREE.Group()
  const web = /cobweb/i.test(name)
  // The box of a free sign is in the frame of its tiles: there, z is the width.
  const [x0, x1] = box && !web ? (onWall ? [box[0], box[1]] : [box[4], box[5]]) : web ? [-0.5, 0.5] : [-0.6, 0.6]
  const [y0, y1] = box && !web ? [Math.max(0, box[2]), box[3]] : web ? [1.75, 2.75] : [0.9, 1.7]
  const [w, h] = [Math.max(0.2, x1 - x0), Math.max(0.2, y1 - y0)]
  const at = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, -depth / 2 + WALL_IN + 0.02)
  const flat = picture.cut || picture.soft
  const board = /dartboard/i.test(name)
  const border = flat ? 0 : Math.min(w, h) * 0.11
  if (!flat && !board) {
    const back = new THREE.Mesh(PLANE, mat(shade(frame, 0.5)))
    back.scale.set(w - border, h - border, 1)
    g.add(back)
    for (const e of [-1, 1]) {
      const side = new THREE.Mesh(BOX, mat(frame))
      side.scale.set(border, h, 0.06)
      side.position.set((e * (w - border)) / 2, 0, 0.02)
      const edge = new THREE.Mesh(BOX, mat(shade(frame, 1.12)))
      edge.scale.set(w - border * 2, border, 0.06)
      edge.position.set(0, (e * (h - border)) / 2, 0.02)
      g.add(side, edge)
    }
  }
  if (board) {
    const rim = new THREE.Mesh(DISC, mat(0x241c16))
    rim.scale.set(w, 0.05, h)
    rim.rotation.x = Math.PI / 2
    g.add(rim)
  }
  const [pw, ph] = [w - border * 2, h - border * 2]
  const canvas = new THREE.Mesh(board ? ROUND : PLANE, pictureMaterial(picture, name, pw / ph))
  canvas.scale.set(pw, ph, 1)
  canvas.position.z = board ? 0.03 : 0.012
  g.add(canvas)
  g.position.copy(at)
  const out = new THREE.Group().add(g)
  if (!onWall) out.rotation.y = Math.PI / 2
  return new THREE.Group().add(out)
}

/** The model with its pictures, its glass and its flames. */
function modelGroup(name: string, model: ModelGeometry, modelMat: THREE.Material, modelClearMat: THREE.Material): THREE.Group {
  const g = new THREE.Group().add(new THREE.Mesh(model.geometry, modelMat))
  if (model.clear) g.add(new THREE.Mesh(model.clear, modelClearMat))
  for (const l of model.layers) g.add(new THREE.Mesh(l.geometry, l.picture ? pictureMaterial(l.picture, name, l.aspect) : glassMaterial()))
  for (const f of model.flames ?? []) addFlame(g, ...f.at, f.r, f.colour)
  return g
}

/** Pieces that have no model of their own, or a wrong one, in the export. They use the model of a piece with the same shape. */
const SAME_SHAPE: Record<string, string> = {
  'House portal (marble)': 'Marble portal',
  'House portal (teak)': 'Teak portal',
  'House portal (mahogany)': 'Mahogany portal',
  'Eternal dresser': 'Mahogany dresser',
  'Eternal gilded dresser': 'Mahogany dresser',
}
export const modelId = (models: ModelIndex | null, name: string): number | undefined => models?.[SAME_SHAPE[name] ?? name] ?? models?.[formerName(name)]
/** The three sizes of a totem, a headstone or a pumpkin have one model in the export: the large one. */
const sizeInName = (name: string) => (/totem|headstone|hallowe'en pumpkin/i.test(name) ? (/medium/.test(name) ? 0.8 : /small/.test(name) ? 0.62 : 1) : 1)

export interface PieceInput {
  name: string
  fp: Footprint
  info: { category: string; subcategory: string }
  looks: Looks | null
  models: ModelIndex | null
  mat: MatFn
  modelMat: THREE.Material
  modelClearMat: THREE.Material
  /** Size of a wall piece along the wall and away from it. Null for a floor piece. */
  onWall: { along: number; across: number } | null
}

/** Build the piece around the centre of its tiles, not turned. `wanted`: number of a game model that is not loaded yet. */
export function buildPiece({ name, fp, info, looks, models, mat, modelMat, modelClearMat, onWall }: PieceInput): { group: THREE.Group; wanted?: number; flat: boolean; fromGame: boolean; glows: boolean } {
  const look = applyMeasured(furnitureLook(name, info.category, info.subcategory, fp.overlay, fp.wall), looks?.[name])
  // The export has no pictures. A rug is only a picture, a cobweb too, and the two small ferns are black
  // cards: the planner draws these. The bearskin is a real shape with a head and claws.
  const isRug = look.kind === 'rug' || look.kind === 'roundrug'
  const own = (isRug && !/bearskin/i.test(name)) || /cobweb|^(small )?fern\b/i.test(name)
  const id = own ? undefined : modelId(models, name)
  const model = id === undefined ? undefined : modelGeometry(id, name)
  const group = new THREE.Group()
  const flat = fp.overlay && look.kind !== 'cobble' && look.kind !== 'floorballoons'
  const cloth: MatFn = (color, extra) => mat(color, { ...extra, userData: { surface: SURFACE.cloth } })
  const paint = isRug ? cloth : mat
  // The drawn shape also says if the piece gives light (it has a glow picture).
  const sign = drawnPicture(name, look.box, look.trim, !!onWall || fp.wall, onWall ? onWall.across : fp.wall ? fp.h : fp.w, mat)
  const drawn = (isRug && drawnRug(name, fp.w - 0.1, fp.h - 0.1)) || sign || (onWall ? buildFurniture(look, onWall.along, onWall.across, paint) : buildFurniture(look, fp.w, fp.h, paint))
  let glows = false
  drawn.traverse((o) => {
    if (o instanceof THREE.Sprite) glows = true
  })
  if (/unlit/i.test(name)) {
    glows = false
    for (const o of [...drawn.children]) if (o instanceof THREE.Sprite) drawn.remove(o)
  }
  if (model) {
    const mesh = modelGroup(name, model, modelMat, modelClearMat)
    mesh.scale.setScalar(sizeInName(name))
    // These have their front at the east side. All other pieces have it at the south side.
    if (/pedestal|^large oven/i.test(name)) mesh.rotation.y = -Math.PI / 2
    if (onWall) {
      // A game wall piece hangs on the west side of its tile. Turn that side to the back of
      // the group (the wall), and move the piece out of the wall, which is thick here.
      mesh.rotation.y = -Math.PI / 2
      mesh.position.z = WALL_IN + 0.01
    }
    group.add(mesh)
    if (model.flames) glows = model.flames.length > 0
    else if (glows) {
      // The export has no light, fire or portal fields: they come from the drawn shape.
      if (look.box) fitToBox(drawn, look.box, !onWall)
      const field = FIELD.has(look.kind)
      for (const o of [...drawn.children]) {
        const lit = o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial && o.material.emissive.getHex() !== 0
        if (!(o instanceof THREE.Sprite) && !(field && lit)) drawn.remove(o)
      }
      group.add(drawn)
    }
  } else {
    // A sign has its size already.
    if (look.box && !sign) fitToBox(drawn, look.box, !onWall)
    group.add(drawn)
  }
  return { group, wanted: id !== undefined && model === undefined ? id : undefined, flat, fromGame: !!model, glows }
}
