// Pictures of furniture seen from straight above, for the 2D plan. They are made in the browser from
// the same 3D shapes as the 3D view, one time for each furniture name.
import * as THREE from 'three'
import type { ModelIndex } from '../lib/gameModels'
import type { SizeOf } from '../lib/pieces'
import { loadModels } from './modelGeometry'
import { drawnMaterial, modelMaterial } from './surfaceMaterial'
import { buildPiece, loadLooks, modelId, type Looks } from './pieceMesh'

export interface TopPicture {
  url: string
  /** The picture is this many tiles larger than the footprint, on each side (tree tops, shadows). */
  pad: number
}

const PX = 72
let stage: { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.OrthographicCamera } | null = null
const cache = new Map<string, TopPicture>()
const mats = new Map<string, THREE.Material>()

function mat(color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.Material {
  const key = `${color}|${JSON.stringify(extra)}`
  let m = mats.get(key)
  if (!m) mats.set(key, (m = drawnMaterial(color, extra)))
  return m
}
const modelMat = modelMaterial()
const modelClearMat = modelMaterial({ transparent: true, depthWrite: false })

function getStage() {
  if (stage) return stage
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(1)
  renderer.setClearColor(0, 0)
  const scene = new THREE.Scene()
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7a66, 1.9))
  const sun = new THREE.DirectionalLight(0xfff2dc, 2.1)
  sun.position.set(-3, 8, -4)
  scene.add(sun)
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60)
  camera.position.set(0, 30, 0)
  camera.up.set(0, 0, -1)
  camera.lookAt(0, 0, 0)
  stage = { renderer, scene, camera }
  return stage
}

export type InfoOf = (name: string) => { category: string; subcategory: string }

function draw(name: string, sizeOf: SizeOf, infoOf: InfoOf, looks: Looks, models: ModelIndex | null): TopPicture | null {
  const { renderer, scene, camera } = getStage()
  const fp = sizeOf(name)
  const { group } = buildPiece({ name, fp, info: infoOf(name), looks, models, mat, modelMat, modelClearMat, onWall: null })
  group.traverse((o) => {
    // A glow is made for the 3D light: on the plan it is only a white stain.
    if (o instanceof THREE.Sprite) o.visible = false
  })
  const box = new THREE.Box3().setFromObject(group)
  if (box.isEmpty()) return null
  const over = Math.max(-box.min.x - fp.w / 2, box.max.x - fp.w / 2, -box.min.z - fp.h / 2, box.max.z - fp.h / 2, 0)
  const pad = Math.min(4, over) + 0.22
  const [tw, th] = [fp.w + pad * 2, fp.h + pad * 2]
  const px = Math.min(PX, 900 / Math.max(tw, th))
  const [w, h] = [Math.round(tw * px), Math.round(th * px)]
  camera.left = -tw / 2
  camera.right = tw / 2
  camera.top = th / 2
  camera.bottom = -th / 2
  camera.updateProjectionMatrix()
  renderer.setSize(w, h, false)
  scene.add(group)
  renderer.render(scene, camera)
  scene.remove(group)
  const out = document.createElement('canvas')
  out.width = w
  out.height = h
  const g = out.getContext('2d')!
  // A soft shadow on all sides, so it is right for each turn of the piece.
  if (!fp.overlay) {
    g.shadowColor = 'rgba(0,0,0,0.6)'
    g.shadowBlur = px * 0.16
  }
  g.drawImage(renderer.domElement, 0, 0)
  return { url: out.toDataURL('image/png'), pad }
}

/**
 * Make the pictures for these furniture names. `ready` is called with all pictures that are done:
 * more than one time when there are many, so the plan fills in step by step. Returns a stop function.
 */
export function topPictures(names: string[], sizeOf: SizeOf, infoOf: InfoOf, models: ModelIndex | null, ready: (done: Map<string, TopPicture>) => void): () => void {
  let live = true
  const keyOf = (name: string) => {
    const fp = sizeOf(name)
    return `${name}|${fp.w}x${fp.h}|${models ? 1 : 0}`
  }
  const done = new Map<string, TopPicture>()
  const todo: string[] = []
  for (const n of names) {
    const hit = cache.get(keyOf(n))
    if (hit) done.set(n, hit)
    else todo.push(n)
  }
  if (done.size) ready(new Map(done))
  if (todo.length)
    void (async () => {
      const ids = todo.map((n) => modelId(models, n)).filter((i) => i !== undefined)
      const [looks] = await Promise.all([loadLooks(), loadModels(ids)])
      while (live && todo.length) {
        const until = performance.now() + 24
        while (todo.length && performance.now() < until) {
          const n = todo.shift()!
          try {
            const pic = draw(n, sizeOf, infoOf, looks, models)
            if (!pic) continue
            cache.set(keyOf(n), pic)
            done.set(n, pic)
          } catch {
            // No WebGL: the plan keeps the small wiki pictures.
            return
          }
        }
        ready(new Map(done))
        await new Promise((r) => setTimeout(r, 0))
      }
    })()
  return () => {
    live = false
  }
}
