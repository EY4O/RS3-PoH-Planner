// A standard material that paints wood grain, stone, metal, cloth or leaves on a plain colour. All of
// it is computed in the shader from the position: there are no picture files.
import * as THREE from 'three'
import { SURFACE, surfaceOf } from '../lib/modelSurface'

const VERTEX_HEAD = /* glsl */ `
varying vec3 vSurfAt;
varying vec3 vSurfUp;
#ifdef SURF_MODEL
attribute vec3 surface;
varying vec3 vSurf;
#endif
`
const VERTEX = /* glsl */ `
#ifdef SURF_MODEL
  vSurf = surface;
  vSurfAt = position;
  vSurfUp = normal;
#else
  vSurfAt = (modelMatrix * vec4(position, 1.0)).xyz;
  vSurfUp = mat3(modelMatrix) * normal;
#endif
`
const FRAGMENT_HEAD = /* glsl */ `
varying vec3 vSurfAt;
varying vec3 vSurfUp;
#ifdef SURF_MODEL
varying vec3 vSurf;
#else
uniform float surfType;
#endif
float surfHash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1) * 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float surfNoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(surfHash(i), surfHash(i + vec3(1, 0, 0)), f.x), mix(surfHash(i + vec3(0, 1, 0)), surfHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(surfHash(i + vec3(0, 0, 1)), surfHash(i + vec3(1, 0, 1)), f.x), mix(surfHash(i + vec3(0, 1, 1)), surfHash(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
`
// Small details fade out where they are smaller than a pixel, so they do not flicker.
const COLOUR = /* glsl */ `
#ifdef SURF_MODEL
  float sType = floor(vSurf.x + 0.5);
  float sAxis = floor(vSurf.z + 0.5);
  diffuseColor.rgb *= vSurf.y;
#else
  float sType = surfType;
  float sAxis = abs(normalize(vSurfUp).y) > 0.6 ? 0.0 : 1.0;
#endif
  float sPx = length(fwidth(vSurfAt));
  float sHeight = 0.0;
  float sRough = 0.9;
  float sMetal = 0.0;
  #define SURF_FADE(freq) (1.0 - smoothstep(0.3 / freq, 0.9 / freq, sPx))
  if (sType == 1.0) {
    vec3 q = sAxis == 0.0 ? vSurfAt : sAxis == 1.0 ? vSurfAt.yzx : vSurfAt.zxy;
    float bend = surfNoise(q * vec3(1.3, 4.0, 4.0)) * 0.12;
    float broad = surfNoise(vec3(q.x * 0.9, (q.yz + bend) * 13.0)) - 0.5;
    float fine = surfNoise(vec3(q.x * 3.0, (q.yz + bend) * 46.0)) - 0.5;
    float g = broad * 0.42 * SURF_FADE(13.0) + fine * 0.34 * SURF_FADE(46.0);
    diffuseColor.rgb *= 1.0 + g;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 0.97, 0.84), clamp(g + 0.3, 0.0, 1.0));
    sHeight = fine * 0.004 * SURF_FADE(46.0);
    sRough = 0.62 - g * 0.3;
  } else if (sType == 2.0) {
    float a = surfNoise(vSurfAt * 4.5) - 0.5;
    float b = surfNoise(vSurfAt * 15.0) - 0.5;
    float c = surfNoise(vSurfAt * 52.0) - 0.5;
    diffuseColor.rgb *= 1.0 + a * 0.22 + b * 0.2 * SURF_FADE(15.0) + c * 0.22 * SURF_FADE(52.0);
    sHeight = b * 0.008 * SURF_FADE(15.0) + c * 0.004 * SURF_FADE(52.0);
    sRough = 0.86;
  } else if (sType == 3.0) {
    float a = surfNoise(vSurfAt * 7.0) - 0.5;
    float b = surfNoise(vSurfAt * vec3(24.0, 90.0, 24.0)) - 0.5;
    diffuseColor.rgb *= 1.0 + a * 0.16 + b * 0.12 * SURF_FADE(60.0);
    sRough = 0.36 + a * 0.24;
    sMetal = 0.5;
  } else if (sType == 4.0) {
    vec3 u = abs(vSurfUp);
    vec2 w = u.y > u.x && u.y > u.z ? vSurfAt.xz : u.x > u.z ? vSurfAt.zy : vSurfAt.xy;
    float weave = sin(w.x * 190.0) * sin(w.y * 190.0) * SURF_FADE(60.0);
    float a = surfNoise(vSurfAt * 6.0) - 0.5;
    diffuseColor.rgb *= 1.0 + a * 0.2 + weave * 0.13;
    sHeight = weave * 0.0012;
    sRough = 0.97;
  } else if (sType == 5.0) {
    float a = surfNoise(vSurfAt * 5.0) - 0.5;
    float b = surfNoise(vSurfAt * 21.0) - 0.5;
    float k = a * 0.34 + b * 0.46 * SURF_FADE(21.0);
    diffuseColor.rgb *= 1.0 + k;
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.16, 1.06, 0.72), clamp(k * 1.6, 0.0, 1.0));
    sHeight = b * 0.02 * SURF_FADE(21.0);
    sRough = 0.8;
  } else {
    diffuseColor.rgb *= 1.0 + (surfNoise(vSurfAt * 7.0) - 0.5) * 0.12;
    sRough = 0.78;
  }
`
const NORMAL = /* glsl */ `
  if (sHeight != 0.0) {
    vec3 sx = dFdx(-vViewPosition);
    vec3 sy = dFdy(-vViewPosition);
    vec3 r1 = cross(sy, normal);
    vec3 r2 = cross(normal, sx);
    float det = dot(sx, r1) * faceDirection;
    vec3 grad = sign(det) * (dFdx(sHeight) * r1 + dFdy(sHeight) * r2);
    normal = normalize(abs(det) * normal - grad);
  }
#if NUM_HEMI_LIGHTS > 0
  if (sMetal > 0.0) {
    // Metal shows the sky above and the ground below, in the colours of the time of day.
    vec3 ray = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);
    vec3 seen = mix(hemisphereLights[0].groundColor * 0.5, hemisphereLights[0].skyColor, smoothstep(-0.1, 0.45, ray.y));
    totalEmissiveRadiance += diffuseColor.rgb * seen * 0.3;
  }
#endif
`

/** Add the painted surface to a material. `type`: one surface for all of it. Without it, the mesh says which (game models). */
function paintSurface<T extends THREE.MeshStandardMaterial>(m: T, type?: number): T {
  if (type === undefined) m.defines = { ...m.defines, SURF_MODEL: '' }
  m.onBeforeCompile = (s) => {
    if (type !== undefined) s.uniforms.surfType = { value: type }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERTEX_HEAD}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAGMENT_HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${COLOUR}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor * sRough / 0.85, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n  metalnessFactor = max(metalnessFactor, sMetal);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${NORMAL}`)
  }
  m.customProgramCacheKey = () => (type === undefined ? 'surface-model' : 'surface-drawn')
  return m
}

/** The material of all game models: the colours and the surface types are in the mesh. */
export const modelMaterial = (extra: THREE.MeshStandardMaterialParameters = {}) =>
  paintSurface(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.FrontSide, shadowSide: THREE.DoubleSide, roughness: 0.85, ...extra }))

/** A material of the planner's own shapes. Light, glass and other special materials stay plain. */
export function drawnMaterial(color: number, extra: Partial<THREE.MeshStandardMaterialParameters> = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra })
  if (extra.emissive !== undefined || extra.transparent || extra.map) return m
  const [r, g, b] = [(color >> 16) & 255, (color >> 8) & 255, color & 255]
  const fixed: unknown = extra.userData?.surface
  const type = typeof fixed === 'number' ? fixed : surfaceOf('', r, g, b)
  // Green is leaves and the other strong colours are cloth on nearly all of the drawn shapes.
  return paintSurface(m, type !== SURFACE.plain ? type : g > r && g > b ? SURFACE.leaf : SURFACE.cloth)
}
