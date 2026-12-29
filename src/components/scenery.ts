// The land around the plot in the 3D view: sky, grass, the bright edge of the plot, trees and hills.
import * as THREE from 'three'
import { BUILD_AREA, PLOT_SIZE } from '../data/rooms'
import { grassCanvas } from '../lib/paint'

export type Daylight = 'day' | 'evening' | 'night'

interface Mood {
  sky: [string, string, string]
  cloud: string
  fog: number
  ambient: [number, number, number]
  sun: [number, number]
  sunAt: [number, number, number]
  fill: [number, number]
  exposure: number
}

const MOODS: Record<Daylight, Mood> = {
  day: { sky: ['#4f8fd0', '#a5cdec', '#e4eef2'], cloud: '255,255,255', fog: 0xd3e2ea, ambient: [0xe8f1ff, 0x7a7348, 1.55], sun: [0xfff0d2, 2.7], sunAt: [PLOT_SIZE + 22, 62, -14], fill: [0xcfe0ff, 0.5], exposure: 1 },
  evening: { sky: ['#4a4f86', '#d68f6c', '#ffd9a0'], cloud: '255,190,150', fog: 0xe0ab84, ambient: [0xffd3b4, 0x5a4a3c, 1.15], sun: [0xff9e56, 2.9], sunAt: [PLOT_SIZE + 60, 26, 40], fill: [0x8f9be0, 0.55], exposure: 1 },
  night: { sky: ['#0a1230', '#1b2a55', '#33477a'], cloud: '120,140,200', fog: 0x1f2c50, ambient: [0x8ea6e8, 0x2a2e48, 1.25], sun: [0xa9bfff, 1.15], sunAt: [-20, 60, -10], fill: [0x5a6cc0, 0.3], exposure: 1 },
}

function random(seed: number) {
  let a = seed
  return () => {
    a = (a * 16807) % 2147483647
    return a / 2147483647
  }
}

function skyTexture(m: Mood, stars: boolean): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = 2048
  c.height = 1024
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 0, 0, 512)
  grad.addColorStop(0, m.sky[0])
  grad.addColorStop(0.62, m.sky[1])
  grad.addColorStop(1, m.sky[2])
  g.fillStyle = grad
  g.fillRect(0, 0, 2048, 1024)
  const rand = random(91)
  if (stars)
    for (let i = 0; i < 1100; i++) {
      g.fillStyle = `rgba(255,255,255,${0.2 + rand() * 0.7})`
      const s = 0.5 + rand() * 0.8
      g.fillRect(rand() * 2048, rand() * 470, s, s)
    }
  for (let i = 0; i < 46; i++) {
    const x = rand() * 2048
    const y = 170 + rand() * 270
    const size = (40 + rand() * 120) * (0.5 + y / 600)
    for (let k = 0; k < 16; k++) {
      const px = x + (rand() - 0.5) * size * 3.2
      const py = y + (rand() - 0.6) * size * 0.45
      const r = size * (0.25 + rand() * 0.4)
      for (const o of [-2048, 0, 2048]) {
        const cg = g.createRadialGradient(px + o, py, 0, px + o, py, r)
        cg.addColorStop(0, `rgba(${m.cloud},${stars ? 0.035 : 0.13})`)
        cg.addColorStop(1, `rgba(${m.cloud},0)`)
        g.fillStyle = cg
        g.fillRect(px + o - r, py - r, r * 2, r * 2)
      }
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export interface Scenery {
  /** Things that show only while you build: the grid and the dark border tiles. */
  build: THREE.Group
  setDaylight: (d: Daylight) => void
  dispose: () => void
}

export function makeScenery(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Scenery {
  const mid = PLOT_SIZE / 2
  const own: { dispose: () => void }[] = []
  const keep = <T extends { dispose: () => void }>(o: T): T => {
    own.push(o)
    return o
  }

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1)
  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.target.position.set(mid, 0, mid)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  Object.assign(sun.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 190 })
  // Soft shadow edges. (The PCFSoftShadowMap type is not used: with it the ground was not drawn in a software renderer.)
  sun.shadow.radius = 3
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.03
  const fill = new THREE.DirectionalLight(0xffffff, 0.5)
  fill.position.set(-20, 30, PLOT_SIZE + 30)
  scene.add(hemi, sun, sun.target, fill)

  const skyMat = keep(new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }))
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(400, 40, 24)), skyMat)
  sky.position.set(mid, -4, mid)
  scene.add(sky)
  const skies = new Map<Daylight, THREE.Texture>()

  // Grass: the meadow and, on top of it, the plot (a little brighter).
  const grass = (repeat: number, turn = 0) => {
    const t = keep(new THREE.CanvasTexture(grassCanvas()))
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat, repeat)
    t.rotation = turn
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }
  const meadow = new THREE.Mesh(keep(new THREE.CircleGeometry(330, 48)), keep(new THREE.MeshStandardMaterial({ map: grass(58, 0.5), color: 0xd2dcc0, roughness: 1 })))
  meadow.rotation.x = -Math.PI / 2
  meadow.position.set(mid, -0.05, mid)
  meadow.receiveShadow = true
  const plot = new THREE.Mesh(keep(new THREE.PlaneGeometry(PLOT_SIZE, PLOT_SIZE)), keep(new THREE.MeshStandardMaterial({ map: grass(6), roughness: 1 })))
  plot.rotation.x = -Math.PI / 2
  plot.position.set(mid, 0, mid)
  plot.receiveShadow = true
  scene.add(meadow, plot)

  // The game shows the edge of the plot as a band of white light on the grass.
  const c = document.createElement('canvas')
  c.width = 4
  c.height = 128
  const g = c.getContext('2d')!
  const grad = g.createLinearGradient(0, 128, 0, 0)
  grad.addColorStop(0, 'rgba(255,255,255,0.95)')
  grad.addColorStop(0.35, 'rgba(255,255,250,0.6)')
  grad.addColorStop(1, 'rgba(255,255,240,0)')
  g.fillStyle = grad
  g.fillRect(0, 0, 4, 128)
  const bandTex = keep(new THREE.CanvasTexture(c))
  const bandMat = keep(new THREE.MeshBasicMaterial({ map: bandTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.75 }))
  const B = 3.2
  const pos: number[] = []
  const uv: number[] = []
  const corner = [[0, 0], [PLOT_SIZE, 0], [PLOT_SIZE, PLOT_SIZE], [0, PLOT_SIZE]]
  const outer = [[-B, -B], [PLOT_SIZE + B, -B], [PLOT_SIZE + B, PLOT_SIZE + B], [-B, PLOT_SIZE + B]]
  for (let i = 0; i < 4; i++) {
    const [a, b, p, q] = [corner[i], corner[(i + 1) % 4], outer[(i + 1) % 4], outer[i]]
    for (const [pt, v] of [[a, 0], [b, 0], [p, 1], [a, 0], [p, 1], [q, 1]] as [number[], number][]) {
      pos.push(pt[0], 0.015, pt[1])
      uv.push(0.5, v)
    }
  }
  const bandGeo = keep(new THREE.BufferGeometry())
  bandGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  bandGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  scene.add(new THREE.Mesh(bandGeo, bandMat))

  // Trees, bushes and hills. One instanced mesh for each part, so they cost almost nothing to draw.
  const rand = random(4242)
  const spots: { x: number; z: number; s: number; pine: boolean }[] = []
  for (let i = 0; i < 330 && spots.length < 150; i++) {
    const a = rand() * Math.PI * 2
    const d = 44 + Math.pow(rand(), 1.5) * 150
    const x = mid + Math.cos(a) * d
    const z = mid + Math.sin(a) * d
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < 5)) continue
    spots.push({ x, z, s: 0.8 + rand() * 0.9, pine: rand() > 0.62 })
  }
  const M = new THREE.Matrix4()
  const Q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const crowd = (geo: THREE.BufferGeometry, colour: number, list: { p: [number, number, number]; s: [number, number, number]; tone: number }[]) => {
    const mesh = new THREE.InstancedMesh(keep(geo), keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true })), Math.max(1, list.length))
    mesh.count = list.length
    const col = new THREE.Color()
    list.forEach((o, i) => {
      Q.setFromAxisAngle(up, (i * 2.399) % 6.28)
      mesh.setMatrixAt(i, M.compose(new THREE.Vector3(...o.p), Q, new THREE.Vector3(...o.s)))
      mesh.setColorAt(i, col.set(colour).multiplyScalar(o.tone))
    })
    mesh.frustumCulled = false
    own.push({ dispose: () => mesh.dispose() })
    scene.add(mesh)
  }
  const leafy = spots.filter((s) => !s.pine)
  const pines = spots.filter((s) => s.pine)
  crowd(new THREE.CylinderGeometry(0.22, 0.42, 3.4, 7), 0x6b4a30, spots.map((s) => ({ p: [s.x, 1.7 * s.s, s.z], s: [s.s, s.s, s.s], tone: 0.8 + rand() * 0.4 })))
  crowd(
    new THREE.IcosahedronGeometry(1.7, 1),
    0x55792b,
    leafy.flatMap((s) => [0, 1, 2, 3].map((k) => ({ p: [s.x + Math.cos(k * 2.1) * 1.1 * s.s * (k ? 1 : 0), (4 + (k ? rand() * 0.8 - 0.3 : 1.1)) * s.s, s.z + Math.sin(k * 2.1) * 1.1 * s.s * (k ? 1 : 0)] as [number, number, number], s: [s.s, s.s * 0.78, s.s] as [number, number, number], tone: 0.75 + rand() * 0.5 }))),
  )
  crowd(
    new THREE.ConeGeometry(1.9, 2.9, 8),
    0x3d6136,
    pines.flatMap((s) => [0, 1, 2].map((k) => ({ p: [s.x, (2.9 + k * 1.55) * s.s, s.z] as [number, number, number], s: [s.s * (1 - k * 0.24), s.s, s.s * (1 - k * 0.24)] as [number, number, number], tone: 0.8 + rand() * 0.35 }))),
  )
  crowd(
    new THREE.IcosahedronGeometry(1, 2),
    0x71883c,
    Array.from({ length: 26 }, (_, i) => {
      const a = (i / 26) * Math.PI * 2 + rand() * 0.2
      const d = 215 + rand() * 60
      return { p: [mid + Math.cos(a) * d, -6, mid + Math.sin(a) * d] as [number, number, number], s: [44 + rand() * 40, 18 + rand() * 30, 44 + rand() * 40] as [number, number, number], tone: 0.8 + rand() * 0.35 }
    }),
  )

  // Only while you build: the tile grid and the darker tiles where you cannot build.
  const build = new THREE.Group()
  const edge = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(PLOT_SIZE, 0), new THREE.Vector2(PLOT_SIZE, PLOT_SIZE), new THREE.Vector2(0, PLOT_SIZE)])
  edge.holes.push(new THREE.Path([[BUILD_AREA.x0, BUILD_AREA.y0], [BUILD_AREA.x0, BUILD_AREA.y1], [BUILD_AREA.x1, BUILD_AREA.y1], [BUILD_AREA.x1, BUILD_AREA.y0]].map(([x, y]) => new THREE.Vector2(x, y))))
  const border = new THREE.Mesh(keep(new THREE.ShapeGeometry(edge)), keep(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide })))
  border.rotation.x = Math.PI / 2
  border.position.y = 0.006
  const lines: number[] = []
  for (let i = 0; i <= PLOT_SIZE; i++) lines.push(i, 0, 0, i, 0, PLOT_SIZE, 0, 0, i, PLOT_SIZE, 0, i)
  const gridGeo = keep(new THREE.BufferGeometry())
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
  const grid = new THREE.LineSegments(gridGeo, keep(new THREE.LineBasicMaterial({ color: 0xf4ffd8, transparent: true, opacity: 0.13, depthWrite: false })))
  grid.position.y = 0.012
  build.add(border, grid)
  scene.add(build)

  const fog = new THREE.Fog(0xffffff, 90, 330)
  scene.fog = fog

  return {
    build,
    setDaylight(d) {
      const m = MOODS[d]
      let t = skies.get(d)
      if (!t) skies.set(d, (t = keep(skyTexture(m, d === 'night'))))
      skyMat.map = t
      skyMat.needsUpdate = true
      fog.color.set(m.fog)
      hemi.color.set(m.ambient[0])
      hemi.groundColor.set(m.ambient[1])
      hemi.intensity = m.ambient[2]
      sun.color.set(m.sun[0])
      sun.intensity = m.sun[1]
      sun.position.set(...m.sunAt)
      fill.color.set(m.fill[0])
      fill.intensity = m.fill[1]
      bandMat.opacity = d === 'night' ? 0.3 : 0.6
      renderer.toneMappingExposure = m.exposure
      renderer.shadowMap.needsUpdate = true
    },
    dispose: () => own.forEach((o) => o.dispose()),
  }
}
