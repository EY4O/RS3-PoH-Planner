import * as THREE from 'three'
import { MODEL_FOLDER } from '../lib/gameModels'
import { SHARED_GEOMETRY } from './furniture3d'

/** Model units for each tile. */
const UNIT = 512

export interface ModelGeometry {
  geometry: THREE.BufferGeometry
  /** Some vertices are transparent. */
  alpha: boolean
}

/** Loaded models. Null: the file is missing or not readable (the drawn shape is used). */
const loaded = new Map<number, ModelGeometry | null>()
const loading = new Map<number, Promise<void>>()

/** sRGB byte -> linear value (three.js lights in linear colour). */
const LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})

/** See scripts/convert-meshes.py for the file format. */
function parse(buf: ArrayBuffer): ModelGeometry | null {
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
  const colour = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) {
    position[i * 3] = src[i * 3] / UNIT
    position[i * 3 + 1] = src[i * 3 + 1] / UNIT
    position[i * 3 + 2] = -src[i * 3 + 2] / UNIT
    colour[i * 4] = LINEAR[rgba[i * 4]]
    colour[i * 4 + 1] = LINEAR[rgba[i * 4 + 1]]
    colour[i * 4 + 2] = LINEAR[rgba[i * 4 + 2]]
    colour[i * 4 + 3] = rgba[i * 4 + 3] / 255
  }
  const order = new Uint32Array(indices)
  for (let i = 0; i + 2 < indices; i += 3) {
    order[i] = idx[i]
    order[i + 1] = idx[i + 2]
    order[i + 2] = idx[i + 1]
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
  geometry.setAttribute('color', new THREE.BufferAttribute(colour, 4))
  geometry.setIndex(new THREE.BufferAttribute(order, 1))
  geometry.computeVertexNormals()
  // The view keeps this geometry when it builds the house again.
  SHARED_GEOMETRY.add(geometry)
  return { geometry, alpha: (flags & 2) !== 0 }
}

/** The model, null if it cannot be used, or undefined if it is not loaded yet. */
export function modelGeometry(id: number): ModelGeometry | null | undefined {
  return loaded.get(id)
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
