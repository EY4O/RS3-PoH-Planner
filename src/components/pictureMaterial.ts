// Materials for the pictures of src/lib/pictures.ts, for flames and for glass. Each one is made one time
// and stays for all pieces: do not dispose them on a rebuild.
import * as THREE from 'three'
import type { Picture } from '../lib/pictures'

const LONG = 512
const made = new Map<string, THREE.MeshStandardMaterial>()

/** `aspect`: width divided by height of the area that the picture covers. */
export function pictureMaterial(picture: Picture, name: string, aspect: number): THREE.MeshStandardMaterial {
  const shape = Math.round(Math.max(0.1, Math.min(10, aspect)) * 10) / 10
  const key = `${picture.key}|${shape}`
  let m = made.get(key)
  if (!m) {
    const c = document.createElement('canvas')
    c.width = Math.max(32, Math.round(LONG * Math.min(1, shape)))
    c.height = Math.max(32, Math.round(LONG * Math.min(1, 1 / shape)))
    picture.draw(c.getContext('2d')!, c.width, c.height, name)
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    map.anisotropy = 8
    m = new THREE.MeshStandardMaterial({ map, roughness: 0.88, side: THREE.DoubleSide })
    if (picture.soft) {
      m.transparent = true
      m.depthWrite = false
    } else if (picture.cut) m.alphaTest = 0.5
    if (picture.glow) {
      m.emissive.set(0xffffff)
      m.emissiveMap = map
      m.emissiveIntensity = picture.glow
    }
    made.set(key, m)
  }
  return m
}

/** Clear glass: nearly invisible from the front, and more solid at the edge of a round shape. */
let glass: THREE.MeshStandardMaterial | null = null
export function glassMaterial(): THREE.MeshStandardMaterial {
  if (!glass) {
    glass = new THREE.MeshStandardMaterial({ color: 0xcfe2ea, transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide })
    glass.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <opaque_fragment>',
        'diffuseColor.a = mix(diffuseColor.a, 0.8, pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.5));\n#include <opaque_fragment>',
      )
    }
  }
  return glass
}

const flames = new Map<number, THREE.SpriteMaterial>()
/** A flame: white and yellow in the middle, the colour of the fire at the edge. */
export function flameMaterial(colour: number): THREE.SpriteMaterial {
  let m = flames.get(colour)
  if (!m) {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 128
    const g = c.getContext('2d')!
    const [r, gr, b] = [(colour >> 16) & 255, (colour >> 8) & 255, colour & 255]
    const drop = (k: number, style: string) => {
      const [w, top, low] = [28 * k, 122 - 116 * k, 122]
      g.fillStyle = style
      g.beginPath()
      g.moveTo(32 + 3 * k, top)
      g.bezierCurveTo(32 + w * 0.3, top + (low - top) * 0.36, 32 + w, top + (low - top) * 0.5, 32 + w * 0.92, low - (low - top) * 0.2)
      g.bezierCurveTo(32 + w * 0.7, low + 2, 32 - w * 0.7, low + 2, 32 - w * 0.92, low - (low - top) * 0.2)
      g.bezierCurveTo(32 - w, top + (low - top) * 0.55, 32 - w * 0.1, top + (low - top) * 0.4, 32 + 3 * k, top)
      g.fill()
    }
    g.filter = 'blur(2px)'
    drop(1, `rgba(${r},${Math.round(gr * 0.55)},${Math.round(b * 0.8)},0.75)`)
    drop(0.78, `rgb(${r},${gr},${b})`)
    drop(0.5, `rgb(${(r + 255 * 2) / 3},${(gr + 236 * 2) / 3},${(b + 150 * 2) / 3})`)
    drop(0.27, '#fffbe8')
    const map = new THREE.CanvasTexture(c)
    map.colorSpace = THREE.SRGBColorSpace
    // The bottom of the picture is on the wick or on the wood.
    m = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
    flames.set(colour, m)
  }
  return m
}
