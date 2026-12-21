import * as THREE from 'three'
import { fogU, GL } from './glsl'

/** Ribbon trails: gas streaks, electron light trails and lightning bolts. One draw call per set. */
export interface Trails {
  n: number
  K: number
  g: THREE.BufferGeometry
  hist: Float32Array
  last: Float32Array
  head: number
  acc: number
  mesh: THREE.Mesh
}

export function makeTrails(parent: THREE.Object3D, n: number, K: number): Trails {
  const V = n * K * 2
  const idx: number[] = []
  for (let i = 0; i < n; i++)
    for (let k = 0; k < K - 1; k++) {
      const a = (i * K + k) * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  const side = new Float32Array(V)
  for (let v = 0; v < V; v++) side[v] = v % 2 ? 1 : -1
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage))
  g.setAttribute('aSide', new THREE.BufferAttribute(side, 1))
  g.setIndex(idx)
  const m = new THREE.ShaderMaterial({
    uniforms: { ...fogU() },
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader:
      GL +
      `attribute vec3 aCol; attribute float aSide; varying vec3 vC; varying float vS;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vC=aCol*(1.-fogF(-mv.z)); vS=aSide; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vC; varying float vS; void main(){ float e=1.-vS*vS; vec3 c=vC*e*e; if(any(isnan(c))||any(isinf(c))) discard; gl_FragColor=vec4(min(c,vec3(12.)),1.); }`,
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 6
  parent.add(mesh)
  return { n, K, g, hist: new Float32Array(n * K * 3), last: new Float32Array(n * 3).fill(-999), head: 0, acc: 0, mesh }
}

/** Record the newest point of every trail. `src(i)` returns trail i's position as [x, y, z]. */
export function trailPush(Tr: Trails, src: (i: number) => ArrayLike<number>, dt: number, iv: number) {
  Tr.acc += dt
  if (Tr.acc >= iv) {
    Tr.acc %= iv
    Tr.head = (Tr.head + 1) % Tr.K
  }
  for (let i = 0; i < Tr.n; i++) {
    const p = src(i), l = i * 3
    // teleport: restart the trail
    if (Math.abs(p[0] - Tr.last[l]) + Math.abs(p[1] - Tr.last[l + 1]) > 1.5) for (let k = 0; k < Tr.K; k++) Tr.hist.set(p, (i * Tr.K + k) * 3)
    else Tr.hist.set(p, (i * Tr.K + Tr.head) * 3)
    Tr.last[l] = p[0]
    Tr.last[l + 1] = p[1]
    Tr.last[l + 2] = p[2]
  }
}

/** Turn the history into ribbon vertices. `colOf(i)` returns a colour, or null to hide trail i. */
export function trailBuild(Tr: Trails, width: number, colOf: (i: number) => ArrayLike<number> | null) {
  const { n, K, hist, head } = Tr
  const P = Tr.g.attributes.position.array as Float32Array, C = Tr.g.attributes.aCol.array as Float32Array
  let px = 0, py = 1
  for (let i = 0; i < n; i++) {
    const c = colOf(i)
    if (!c) {
      C.fill(0, i * K * 6, (i + 1) * K * 6)
      continue
    }
    for (let k = 0; k < K; k++) {
      const a = (i * K + ((head - k + K) % K)) * 3, b = (i * K + ((head - k - 1 + 2 * K) % K)) * 3
      const x = hist[a], y = hist[a + 1], z = hist[a + 2]
      if (k < K - 1) {
        const dx = x - hist[b], dy = y - hist[b + 1], l = Math.hypot(dx, dy)
        if (l > 1e-4) {
          px = -dy / l
          py = dx / l
        }
      }
      const tp = 1 - k / (K - 1), wd = width * (0.2 + 0.8 * tp), f = tp * tp
      const o = (i * K + k) * 6
      P[o] = x + px * wd; P[o + 1] = y + py * wd; P[o + 2] = z
      P[o + 3] = x - px * wd; P[o + 4] = y - py * wd; P[o + 5] = z
      C[o] = C[o + 3] = c[0] * f; C[o + 1] = C[o + 4] = c[1] * f; C[o + 2] = C[o + 5] = c[2] * f
    }
  }
  Tr.g.attributes.position.needsUpdate = true
  Tr.g.attributes.aCol.needsUpdate = true
}

/** A single trail used as a lightning bolt with `n` segments. */
export const makeBolt = (parent: THREE.Object3D, n: number) => makeTrails(parent, 1, n)

/** Re-roll a bolt as a jagged line from a to b. `amp` is how far it strays; `RR` is the look's random source. */
export function regenBolt(Tr: Trails, a: THREE.Vector3, b: THREE.Vector3, amp: number, RR: (lo: number, hi: number) => number) {
  for (let k = 0; k < Tr.K; k++) {
    const t = k / (Tr.K - 1), s = Math.sin(Math.PI * t) * amp
    Tr.hist.set(
      [a.x + (b.x - a.x) * t + RR(-1, 1) * s * 0.4, a.y + (b.y - a.y) * t + RR(-1, 1) * s, a.z + (b.z - a.z) * t],
      ((Tr.K - 1 - k + Tr.head + 1) % Tr.K) * 3,
    )
  }
}
