import * as THREE from 'three'
import { MODEL_FOLDER } from '../lib/gameModels'
import { hiddenFaces, modelFlames, modelLayers, type Flame, type Layer } from '../lib/modelDetails'
import { refineMesh, type PlainMesh } from '../lib/modelSurface'
import type { Picture } from '../lib/pictures'
import { SHARED_GEOMETRY } from './furniture3d'

/** Model units for each tile. */
const UNIT = 512

export interface ModelGeometry {
  geometry: THREE.BufferGeometry
  /** The faces that you can see through. They are apart: with them in one mesh, the far side of the solid parts shows in front. */
  clear: THREE.BufferGeometry | null
  /** Faces with a picture. Null: glass. `aspect`: width divided by height. */
  layers: { geometry: THREE.BufferGeometry; picture: Picture | null; aspect: number }[]
  /** Where the flames are. Null: use the light of the drawn shape. */
  flames: Flame[] | null
}

/** Loaded models. Null: the file is missing or not readable (the drawn shape is used). */
const loaded = new Map<number, PlainMesh | null>()
const ready = new Map<string, ModelGeometry>()
const loading = new Map<number, Promise<void>>()

/** sRGB byte -> linear value (three.js lights in linear colour). */
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})

/** See scripts/convert-meshes.py for the file format. */
function parse(buf: ArrayBuffer): PlainMesh | null {
  const view = new DataView(buf)
  if (buf.byteLength < 16 || view.getUint32(0, true) !== 0x4d484f50) return null // "POHM"
  const count = view.getUint32(4, true)
  const indices = view.getUint32(8, true)
  const flags = view.getUint32(12, true)
  const start = (16 + count * 10 + 3) & ~3
  if (buf.byteLength < start + indices * (flags & 1 ? 4 : 2)) return null
  const src = new Int16Array(buf, 16, count * 3)
  const rgba = new Uint8Array(buf, 16 + count * 6, count * 4)
  const idx = flags & 1 ? new Uint32Array(buf, start, indices) : new Uint16Array(buf, start, indices)

  // The game has north as +z. The 3D view has south as +z, so z is turned over, and each
  // triangle then gets the opposite vertex order to keep its front side.
  const position = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    position[i * 3] = src[i * 3] / UNIT
    position[i * 3 + 1] = src[i * 3 + 1] / UNIT
    position[i * 3 + 2] = -src[i * 3 + 2] / UNIT
  }
  const order = new Uint32Array(indices)
  for (let i = 0; i + 2 < indices; i += 3) {
    order[i] = idx[i]
    order[i + 1] = idx[i + 2]
    order[i + 2] = idx[i + 1]
  }
  return { position, rgba, index: order }
}

/** The faces of one layer, with the picture stretched over their box. */
function layerGeometry({ position, index }: PlainMesh, { faces, axis, picture, disc }: Layer): ModelGeometry['layers'][number] {
  if (disc) {
    const round = new THREE.CircleGeometry(disc.r, 40).translate(...disc.at)
    SHARED_GEOMETRY.add(round)
    return { geometry: round, picture, aspect: 1 }
  }
  const at = new Float32Array(faces.length * 9)
  faces.forEach((f, i) => {
    for (let k = 0; k < 3; k++) at.set(position.subarray(index[f * 3 + k] * 3, index[f * 3 + k] * 3 + 3), i * 9 + k * 3)
  })
  // Seen from the front: u goes to the right and v goes up.
  const uv = new Float32Array(faces.length * 6)
  const box = new THREE.Box2()
  const p = new THREE.Vector2()
  const flat = (i: number) => (axis === 0 ? p.set(-at[i * 3 + 2], at[i * 3 + 1]) : axis === 1 ? p.set(at[i * 3], -at[i * 3 + 2]) : p.set(at[i * 3], at[i * 3 + 1]))
  for (let i = 0; i < faces.length * 3; i++) box.expandByPoint(flat(i))
  const size = box.getSize(new THREE.Vector2()).max(new THREE.Vector2(0.001, 0.001))
  for (let i = 0; i < faces.length * 3; i++) flat(i).sub(box.min).divide(size).toArray(uv, i * 2)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(at, 3))
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  SHARED_GEOMETRY.add(geometry)
  return { geometry, picture, aspect: size.x / size.y }
}

/** The model, null if it cannot be used, or undefined if it is not loaded yet. The name helps to find what it is made of. */
export function modelGeometry(id: number, name: string): ModelGeometry | null | undefined {
  const src = loaded.get(id)
  if (!src) return src
  // Two pieces can have one model: lit and unlit candles, or a mural and a ritual marker.
  const key = `${id}|${name}`
  let model = ready.get(key)
  if (!model) {
    const layers = modelLayers(name, src)
    const hidden = hiddenFaces(name, src, layers)
    const mesh = refineMesh(name, hidden.size ? { ...src, index: src.index.filter((_, i) => !hidden.has(Math.floor(i / 3))) } : src)
    const colour = new Float32Array(mesh.rgba.length)
    for (let i = 0; i < colour.length; i++) colour[i] = i % 4 === 3 ? mesh.rgba[i] / 255 : LINEAR[mesh.rgba[i]]
    const solid: number[] = []
    const seeThrough: number[] = []
    for (let v = 0; v < mesh.position.length / 3; v += 3) {
      const clear = Math.min(mesh.rgba[v * 4 + 3], mesh.rgba[v * 4 + 7], mesh.rgba[v * 4 + 11]) < 250
      ;(clear ? seeThrough : solid).push(v)
    }
    const part = (faces: number[]) => {
      const take = (from: Float32Array, size: number) => {
        if (faces.length * 3 * size === from.length) return new THREE.BufferAttribute(from, size)
        const out = new Float32Array(faces.length * 3 * size)
        faces.forEach((v, i) => out.set(from.subarray(v * size, (v + 3) * size), i * 3 * size))
        return new THREE.BufferAttribute(out, size)
      }
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', take(mesh.position, 3))
      g.setAttribute('normal', take(mesh.normal, 3))
      g.setAttribute('color', take(colour, 4))
      g.setAttribute('surface', take(mesh.surface, 3))
      // The view keeps this geometry when it builds the house again.
      SHARED_GEOMETRY.add(g)
      return g
    }
    ready.set(key, (model = { geometry: part(solid), clear: seeThrough.length ? part(seeThrough) : null, layers: layers.map((l) => layerGeometry(src, l)), flames: modelFlames(name, src) }))
  }
  return model
}

/** Load the models that are not loaded yet. The promise is done when all of them are ready. */
export function loadModels(ids: number[]): Promise<void[]> {
  return Promise.all(
    ids.map((id) => {
      let p = loading.get(id)
      if (!p) {
        p = fetch(`${MODEL_FOLDER}${id}.bin`)
          .then((r) => (r.ok ? r.arrayBuffer() : null))
          .then((buf) => void loaded.set(id, buf ? parse(buf) : null))
          .catch(() => void loaded.set(id, null))
        loading.set(id, p)
      }
      return p
    }),
  )
}
