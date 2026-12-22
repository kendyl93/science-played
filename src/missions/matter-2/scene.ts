import * as THREE from 'three'
import { GL, Look, addBeams, addCloud, addPoints, addSkyDome, createTardi, fogU, makeRng, pointsGeo, sstep, type Rng } from '../../look'
import type { Follow, Frame } from './follow'
import { viewFor } from './follow'
import type { Forge, Particle } from './sim/forge'
import { FORGE } from './sim/forge'
import type { Caster, Projector } from './sim/pick'
import { color, DUST, FREE, GAIN, HAZE, HAZE_SHARE, NEON, PALETTE } from './palette'
import { createIntroWorld, LAND, surge } from './introScene'
import { ease, M_PER_UNIT, STOPS, type Intro } from './sim/intro'
import type { Finale } from './sim/finale'
import { DUST_SHARE, NUCLEON_R, ORBITAL_IDS, dustPoint, packNucleus, sampleOrbital, type OrbitalId, type Vec3 } from './sim/atom'

/** the camera's vertical field of view on a wide window; a narrow one gets a wider lens (`viewFor`), set on every resize */
export const FOV = 40

/** the three clouds that make one orbital: speckled dust, a few brighter grains, and the haze that gives it volume */
export interface OrbitalView {
  dust: THREE.Points
  grains: THREE.Points
  haze: THREE.Points
}

export interface Matter2World {
  /** everything the mission draws; add it to the scene */
  root: THREE.Group
  fog: THREE.FogExp2
  /** look time of this frame, for the post pass */
  readonly time: number
  /** call when the canvas size or pixel ratio changes */
  resize(width: number, height: number, dpr: number): void
  /** where a world point lands on screen (CSS pixels, and its distance from the camera); null behind the camera */
  project: Projector
  /** the ray through a screen point, for tapping an orbital's cloud */
  cast: Caster
  /** a world point in camera space (x right, y up, a point in front has z < 0), for the soft pointer */
  toCamera: (p: Vec3) => Vec3
  /** draw one frame: nucleus, electrons, Tardi, the far layer, then the camera from the follow view */
  update(dt: number): void
  readonly orbitals: Record<OrbitalId, OrbitalView>
  /** how many things the scene draws, for scripted checks */
  readonly objects: number
  /** what the post chain should do this frame: bloom (strength, radius, threshold) and the colour grade; the stage reads it */
  readonly fx: { bloom: [number, number, number]; grade: [number, number, number]; ripple: [number, number, number, number] }
  /** where the exit's gate is, in the world (null until the finale opens it) */
  readonly exit: Vec3 | null
  /** stop listening to the forge */
  dispose(): void
}

/** the zoom intro and the finale: the scene draws them from these, and never changes them */
export interface Drive {
  intro: Intro
  finale: Finale
}

/** what the scene is given to draw and aim the camera from: the follow view, the rules, the intro and finale, what to frame, and the view's size (which the scene writes) */
export interface WorldLink {
  follow: Follow
  forge: Forge
  drive: Drive
  frame: Frame
  view: { w: number; h: number; tanH: number }
}

/** Tardi's body is built for a 0.8 scale; the atom is bigger than Matter 1's box */
const TARDI_SCALE = 1.19
/** in the zoom intro's world Tardi is a little smaller, and the fall starts this far above where play begins */
const ZOOM_TARDI = 1.05
const FALL_HEIGHT = 16
/** the haze at the start of the fall: the amber of the cloud he lands in */
const FALL_FOG = [0.1, 0.058, 0.02]
/** the haze's density: the air is the same as under the old orbit camera, which sat much farther back */
const FOG_SCALE = 1.25
/** the electron's disc: its width in game units (a proton is 0.9 across in the nucleus) */
const ELECTRON_D = 0.52
/** the electron's disc is dimmer than its glow, so the white minus on it reads (a bright disc would fill the minus in) */
const DISC = [1.0, 0.7, 0.26]
/** the exit's gate: how far its ring reaches */
const GATE_R = 1.9

const dirOn = (r: Rng): Vec3 => {
  const z = r.RR(-1, 1), t = r.RR(0, Math.PI * 2), q = Math.sqrt(1 - z * z)
  return [q * Math.cos(t), q * Math.sin(t), z]
}

/**
 * Builds the drawn world of Into the atom from the shared look: the carbon nucleus, the five orbitals as probability
 * dust, six electrons, an amber haze with light falling through, faint distant atoms and Tardi floating by a lobe.
 * The camera is driven here from the `Follow` view.
 */
export function createMatter2World(opts: { small: boolean; reduced: boolean }, camera: THREE.PerspectiveCamera, link: WorldLink): Matter2World {
  const { follow, forge, drive, frame: askFrame, view } = link
  const look = new Look(opts)
  const { small, reduced, RR, u: U } = look
  // `top` holds the forge's world (`root`), the zoom intro's world, Tardi, and the haze over the screen
  const top = new THREE.Group()
  const root = new THREE.Group()
  top.add(root)
  const add = <T extends THREE.Object3D>(o: T) => (root.add(o), o)
  const Q = small ? 0.45 : 1 // the particle budget
  const P = PALETTE

  const fog = new THREE.FogExp2(color(P.fog), P.fogDensity)
  const sky = addSkyDome(look, root, {
    top: color(P.sky.top), mid: color(P.sky.mid), bottom: color(P.sky.bottom), nebulaA: color(P.sky.nebulaA), nebulaB: color(P.sky.nebulaB),
    glow: color(P.sky.glow), glowDir: new THREE.Vector3(...P.sky.glowDir),
  })

  // ---- orbitals: probability dust, dense where the electron is likely and thin toward the edges (order matters: the look's random source) ----
  const orbitals = {} as Record<OrbitalId, OrbitalView>
  for (const id of ['s2', 's1', 'px', 'py', 'pz'] as const) {
    const c = P.orbital[id], n = Math.round(DUST.n * DUST_SHARE[id] * Q)
    // a phone gets 45% of the specks; each one is a little bigger and brighter, so the clouds keep their body
    const dustSize = DUST.size.map((v) => v * (small ? DUST.phoneSize : 1)) as [number, number]
    const dustAlpha = DUST.alpha.map((v) => v * (small ? DUST.phoneAlpha : 1)) as [number, number]
    const dust = addCloud(look, root, { n, sample: () => dustPoint(id, look), color: c, size: dustSize, alpha: dustAlpha, shape: 3, mode: 3, order: 3 })
    const grains = addCloud(look, root, {
      n: Math.round(n * 0.06), sample: () => dustPoint(id, look), color: [c[0] * 1.6, c[1] * 1.6, c[2] * 1.6], minK: 0.6,
      size: [dustSize[1] * 1.4, dustSize[1] * 2.4], alpha: [0.5, 1], shape: 2, mode: 3, order: 3,
    })
    const haze = addCloud(look, root, {
      n: Math.round(HAZE.n * (small ? 0.6 : 1)), sample: () => sampleOrbital(id, look), color: c,
      size: HAZE.size.map((s) => s * (id === 's2' ? 1.5 : 1)) as [number, number], alpha: HAZE.alpha.map((a) => a * HAZE_SHARE[id]) as [number, number],
      shape: 0, mode: 0, order: 2,
    })
    ;[dust, grains, haze].forEach((p, i) => (p.name = `${id}:${['dust', 'grains', 'haze'][i]}`))
    orbitals[id] = { dust, grains, haze }
  }

  // the orbitals dim when empty and fill up as electrons arrive; each cloud's gain is eased toward its target every frame
  const gainMats = {} as Record<OrbitalId, THREE.ShaderMaterial[]>
  for (const id of ORBITAL_IDS) gainMats[id] = [orbitals[id].dust, orbitals[id].grains, orbitals[id].haze].map((p) => p.material as THREE.ShaderMaterial)
  const gain = Object.fromEntries(ORBITAL_IDS.map((id) => [id, 0])) as Record<OrbitalId, number>
  /** a placed electron makes its orbital flare for a moment */
  const pulse = Object.fromEntries(ORBITAL_IDS.map((id) => [id, 0])) as Record<OrbitalId, number>

  // ---- nucleus: protons (blue, each with a "+") and neutrons (red), as many as the forge says. Its own random source keeps it the same on every device. ----
  const NCAP = 20
  const nucMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uP: { value: color(P.proton) }, uN: { value: color(P.neutron) }, uPlus: { value: color(P.plus) }, uL: { value: new THREE.Vector3() }, ...fogU() },
    fog: true,
    vertexShader:
      GL +
      `attribute float aK; varying vec3 vN, vV, vC; varying float vK, vD;
      void main(){ mat4 mvm=viewMatrix*modelMatrix*instanceMatrix; vec4 mv=mvm*vec4(position,1.);
        vN=normalize(mat3(mvm)*normal); vV=-mv.xyz; vC=(mvm*vec4(0.,0.,0.,1.)).xyz; vK=aK; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader:
      GL +
      `uniform float uTime; uniform vec3 uP, uN, uPlus, uL; varying vec3 vN, vV, vC; varying float vK, vD;
      void main(){ vec3 N=normalize(vN), V=normalize(vV), Vc=normalize(-vC);
        float ndv=clamp(dot(N,V),0.,1.);
        vec3 base=mix(uP,uN,vK);
        float wrap=clamp((dot(N,uL)+.45)/1.45,0.,1.);
        float fr=pow(max(1.-ndv,0.),2.4), core=pow(max(ndv,0.),1.6);
        float sss=vn(N.xy*3.+vec2(uTime*.4,vK*7.))*.5+.5;
        vec3 c=base*(.06+.5*wrap)+base*core*(.25+.2*sss)+mix(base,vec3(1.),.3)*fr*1.1;
        vec3 H=normalize(uL+V); c+=vec3(1.)*pow(max(dot(N,H),0.),36.)*.45;
        if(vK<.5){
          // the "+" on a proton: two bars drawn on the side that faces the camera
          vec3 Rt=normalize(cross(vec3(0.,1.,0.),Vc)), Up=cross(Vc,Rt);
          vec2 q=vec2(dot(N,Rt),dot(N,Up));
          float aa=fwidth(q.x)+fwidth(q.y)+1e-4, w=.1, l=.5;
          float hb=(1.-smoothstep(w-aa,w+aa,abs(q.y)))*(1.-smoothstep(l-aa,l+aa,abs(q.x)));
          float vb=(1.-smoothstep(w-aa,w+aa,abs(q.x)))*(1.-smoothstep(l-aa,l+aa,abs(q.y)));
          float pl=max(hb,vb)*smoothstep(.45,.75,dot(N,Vc));
          c=mix(c,uPlus,pl);
        }
        gl_FragColor=vec4(mix(c,fogColor,fogF(vD)),1.); }`,
  })
  const sphere = new THREE.IcosahedronGeometry(1, small ? 3 : 4)
  const nucGeo = sphere.clone()
  const nucK = new THREE.InstancedBufferAttribute(new Float32Array(NCAP), 1)
  nucK.setUsage(THREE.DynamicDrawUsage)
  nucGeo.setAttribute('aK', nucK)
  const nuc = new THREE.InstancedMesh(nucGeo, nucMat, NCAP)
  nuc.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  nuc.frustumCulled = false
  nuc.renderOrder = 5
  nuc.name = 'nucleus'
  add(nuc)
  // a two-tone halo: warm over the whole nucleus, blue on the protons' side and red on the neutrons'; it swells as the nucleus grows
  const haloG = pointsGeo(4)
  addPoints(root, haloG, look.pointsMat(0, 0), 1)
  const HALO: [number[], number, number, number][] = [[P.nucleusGlow, 9, 0.55, 0], [P.nucleusGlow, 4.2, 0.9, 0], [P.proton, 6, 0.25, 0.4], [P.neutron, 6, 0.25, -0.4]]
  const nucLight = new THREE.Vector3(-0.4, 0.8, 0.5)

  /** the nucleons as drawn: each eases toward its place in the packed nucleus, and a new one grows as it arrives */
  interface Slot {
    kind: 0 | 1
    pos: Vec3
    target: Vec3
    grow: number
  }
  let slots: Slot[] = []
  /** where the next nucleons come in from (the release point), set by the forge's events */
  let entry: Vec3 | null = null
  const shown = { p: 0, n: 0 }
  function syncNucleus() {
    const want = { p: forge.protons, n: forge.neutrons }
    if (want.p === shown.p && want.n === shown.n) return
    const rebuild = want.p < shown.p || want.n < shown.n
    if (rebuild) slots = []
    const pack = packNucleus(makeRng(12 + want.p * 37 + want.n), want.p, want.n)
    const have = { 0: slots.filter((s) => s.kind === 0).length, 1: slots.filter((s) => s.kind === 1).length }
    for (const k of [0, 1] as const)
      for (let i = have[k]; i < (k === 0 ? want.p : want.n); i++) {
        const at: Vec3 = entry ? [entry[0], entry[1], entry[2]] : [0, 0, 0]
        slots.push({ kind: k, pos: at, target: at, grow: entry ? 0 : 1 })
      }
    // give each nucleon the nearest free place of its kind in the new packing
    for (const k of [0, 1] as const) {
      const mine = slots.filter((s) => s.kind === k)
      const free = pack.pos.filter((_, i) => pack.kind[i] === k)
      const pairs: [number, number, number][] = []
      mine.forEach((s, i) => free.forEach((f, j) => pairs.push([Math.hypot(s.pos[0] - f[0], s.pos[1] - f[1], s.pos[2] - f[2]), i, j])))
      pairs.sort((x, y) => x[0] - y[0])
      const usedS = new Set<number>(), usedF = new Set<number>()
      for (const [, i, j] of pairs) {
        if (usedS.has(i) || usedF.has(j)) continue
        usedS.add(i)
        usedF.add(j)
        mine[i].target = free[j]
      }
    }
    if (rebuild || !entry) for (const s of slots) if (!entry) s.pos = [...s.target] as Vec3
    shown.p = want.p
    shown.n = want.n
    entry = null
    nucK.array.set(slots.map((s) => s.kind))
    nucK.needsUpdate = true
    nuc.count = slots.length
  }

  // ---- free particles: protons and neutrons as spheres, an alpha as four, electrons as bright dots, each with a halo ----
  const FCAP = 40
  const freeGeo = sphere.clone()
  const freeK = new THREE.InstancedBufferAttribute(new Float32Array(FCAP * 4), 1)
  freeK.setUsage(THREE.DynamicDrawUsage)
  freeGeo.setAttribute('aK', freeK)
  const free = new THREE.InstancedMesh(freeGeo, nucMat, FCAP * 4)
  free.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  free.frustumCulled = false
  free.renderOrder = 6
  free.name = 'free particles'
  free.count = 0
  add(free)
  const haloF = pointsGeo(FCAP), coreF = pointsGeo(FCAP), trailF = pointsGeo(FCAP * 4), pullF = pointsGeo(64)
  addPoints(root, haloF, look.pointsMat(0, 0), 4)
  addPoints(root, coreF, look.pointsMat(4, 0), 8)
  addPoints(root, trailF, look.pointsMat(0, 0), 4)
  addPoints(root, pullF, look.pointsMat(0, 0), 8)
  // an alpha: two protons and two neutrons, stuck together at the corners of a tetrahedron
  const TET: Vec3[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map((v) => v.map((x) => (x / Math.sqrt(3)) * 0.5) as Vec3)
  const FREE_R = 0.62, ALPHA_R = 0.44

  // ---- electrons: each placed one glides between likely places in its orbital ----
  // the first six draws keep the scene's random source where it stood when carbon's six were drawn here, so the background is unchanged
  for (const id of ['s1', 's1', 's2', 's2', 'px', 'py'] as OrbitalId[]) (sampleOrbital(id, look), sampleOrbital(id, look), RR(0, 1), RR(0.9, 1.8))
  const erng = makeRng(31)
  interface Electron {
    id: OrbitalId
    a: Vec3
    b: Vec3
    t: number
    d: number
    age: number
  }
  const ECAP = 12
  let elec: Electron[] = []
  // each electron is a bright disc with a minus on it (a sprite that always faces the camera), in a soft halo
  const eG = pointsGeo(ECAP), eH = pointsGeo(ECAP)
  addPoints(root, eH, look.pointsMat(2, 0), 6)
  addPoints(root, eG, look.pointsMat(4, 0), 7)
  /** where an electron that just arrived comes in from, per orbital */
  const arrive: Partial<Record<OrbitalId, Vec3>> = {}
  function syncElectrons() {
    const have = (id: OrbitalId) => elec.filter((e) => e.id === id).length
    for (const id of ORBITAL_IDS) {
      let n = have(id)
      while (n < forge.electrons[id] && elec.length < ECAP) {
        const from = arrive[id]
        elec.push({ id, a: from ? [...from] as Vec3 : sampleOrbital(id, erng), b: sampleOrbital(id, erng), t: from ? 0 : erng.rnd(), d: from ? 0.8 : erng.RR(0.9, 1.8), age: from ? 0 : 9 })
        delete arrive[id]
        n++
      }
      while (n > forge.electrons[id]) {
        elec.splice(elec.findIndex((e) => e.id === id), 1)
        n--
      }
    }
  }

  // ---- light effects: soft flashes and rings (bounces, hits, placed particles) ----
  interface Fx {
    pos: Vec3
    col: number[]
    s0: number
    s1: number
    life: number
    t: number
    a: number
  }
  const FXCAP = 28
  const fxG = pointsGeo(FXCAP), fxRingG = pointsGeo(FXCAP)
  addPoints(root, fxG, look.pointsMat(0, 0), 9)
  addPoints(root, fxRingG, look.pointsMat(1, 0), 9)
  const fx: Fx[] = [], fxRing: Fx[] = []
  const burst = (list: Fx[], pos: Vec3, col: number[], s0: number, s1: number, life: number, a = 1) => {
    if (list.length >= FXCAP) list.shift()
    list.push({ pos: [...pos] as Vec3, col, s0, s1, life, t: 0, a })
  }
  const writeFx = (g: THREE.BufferGeometry, list: Fx[], dt: number) => {
    const a = g.attributes
    for (let i = list.length - 1; i >= 0; i--) if ((list[i].t += dt) >= list[i].life) list.splice(i, 1)
    for (let i = 0; i < FXCAP; i++) {
      const f = list[i]
      if (!f) {
        a.aA.setX(i, 0)
        continue
      }
      const k = f.t / f.life, e = 1 - (1 - k) * (1 - k)
      a.position.setXYZ(i, f.pos[0], f.pos[1], f.pos[2])
      a.aCol.setXYZ(i, f.col[0], f.col[1], f.col[2])
      a.aSize.setX(i, f.s0 + (f.s1 - f.s0) * e)
      a.aA.setX(i, f.a * (1 - k) * (1 - k))
    }
    a.position.needsUpdate = a.aCol.needsUpdate = a.aSize.needsUpdate = a.aA.needsUpdate = true
  }
  const offEvents = forge.on((e) => {
    switch (e.type) {
      case 'reset':
        slots = []
        shown.p = shown.n = 0
        elec = []
        entry = null
        fx.length = fxRing.length = 0
        break
      case 'placed':
        if (e.where === 'nucleus') {
          entry = e.at
          burst(fx, [0, 0, 0], P.nucleusGlow, 5, 13, 0.7, 0.7)
        } else {
          arrive[e.where] = e.at
          pulse[e.where] = 1
          burst(fx, e.at, FREE.flash, 1.5, 5, 0.5, 0.8)
        }
        break
      case 'bounce':
        if (e.kind === 'fall' && e.to) {
          arrive[e.to] = e.at
          pulse[e.to] = 1.4
          burst(fx, e.at, FREE.flash, 2, 16, 0.9, 1)
          burst(fxRing, e.at, FREE.flash, 1, 12, 0.8, 0.9)
        } else {
          burst(fxRing, e.at, e.kind === 'repel' ? FREE.hit : FREE.marker, 1, 12, 0.7, 0.9)
          burst(fx, e.at, e.kind === 'repel' ? FREE.hit : FREE.marker, 2, 8, 0.5, 0.7)
        }
        break
      case 'hit':
        burst(fxRing, e.at, FREE.hit, 1.5, 14, 0.8, 1)
        burst(fx, e.at, FREE.hit, 3, 12, 0.6, 0.9)
        break
      case 'grab':
        burst(fx, e.at, FREE.marker, 1.2, 4, 0.35, 0.6)
        break
      case 'element':
        burst(fxRing, [0, 0, 0], P.nucleusGlow, 3, 22, 1.2, 0.8)
        break
    }
  })

  // ---- the charge halo around Tardi, and the marker for where Tardi is flying ----
  const auraG = pointsGeo(2), markG = pointsGeo(1)
  addPoints(root, auraG, look.pointsMat(0, 0), 8)
  addPoints(root, markG, look.pointsMat(1, 0), 8)

  // ---- motes through the whole volume, and big soft bokeh ----
  addCloud(look, root, {
    n: Math.round(1800 * Q), sample: () => { const d = dirOn(look), r = 3 + Math.pow(look.rnd(), 0.6) * 42; return [d[0] * r, d[1] * r, d[2] * r] },
    color: P.motes, size: [0.035, 0.11], alpha: [0.3, 1], shape: 2, mode: 4, order: 2,
  })
  addCloud(look, root, {
    n: Math.round(26 * Q + 6), sample: () => { const d = dirOn(look), r = RR(14, 40); return [d[0] * r, d[1] * r * 0.6, d[2] * r] },
    color: P.motes, size: [0.5, 1.4], alpha: [0.05, 0.14], shape: 0, mode: 4, order: 2,
  })

  // ---- the distant layer: faint atoms (a dot with a halo) on a lattice, far behind and fogged ----
  const far = new THREE.Group()
  add(far)
  {
    const S = 16, pos: Vec3[] = []
    for (let x = -6; x <= 6; x++)
      for (let y = -3; y <= 3; y++)
        for (let z = -6; z <= 6; z++) {
          const p: Vec3 = [x * S, y * S, z * S], r = Math.hypot(...p)
          if (r > 34 && r < 100) pos.push(p)
        }
    const n = pos.length, gH = pointsGeo(n), gR = pointsGeo(n), gC = pointsGeo(n)
    pos.forEach((p, i) => {
      const s = RR(0.8, 1.2), seed = look.rnd()
      for (const [g, c, size, alpha] of [[gH, P.far.halo, 9, 0.22], [gR, P.far.halo, 5.5, 0.16], [gC, P.far.core, 0.9, 0.8]] as const) {
        g.attributes.position.setXYZ(i, ...p)
        g.attributes.aCol.setXYZ(i, c[0], c[1], c[2])
        g.attributes.aSize.setX(i, size * s)
        g.attributes.aA.setX(i, alpha)
        g.attributes.aSeed.setX(i, seed)
      }
    })
    addPoints(far, gH, look.pointsMat(0, 5), 0)
    addPoints(far, gR, look.pointsMat(1, 5), 0)
    addPoints(far, gC, look.pointsMat(2, 5), 0)
  }

  // ---- light falling through, like a cathedral, with dust caught in it ----
  const beams = addBeams(look, root, {
    n: 9, dir: [0.18, -1, 0.12], color: P.beams.color, length: [45, 70], width: [1.5, 4.5], spread: 13, motes: Math.round(900 * Q), moteColor: P.beams.moteColor,
  })

  // ---- Tardi, shrunk, flying where the forge sends it ----
  const tardi = createTardi(look)
  // Tardi is drawn in the zoom intro's world as well as the forge's, so he hangs on `top`
  const pivot = new THREE.Group()
  top.add(pivot)
  pivot.scale.setScalar(TARDI_SCALE)
  pivot.add(tardi.root)

  // ---- the neon glow of the finale: light flooding the haze, and the gate it opens ----
  const neonHaze = addCloud(look, root, {
    n: Math.round(240 * Q + 30), sample: () => { const d = dirOn(look), r = Math.pow(look.rnd(), 0.7) * 13; return [d[0] * r, d[1] * r, d[2] * r] },
    color: NEON.light, size: [4, 10], alpha: [0.014, 0.034], shape: 0, mode: 5, order: 2,
  })
  const neonMat = neonHaze.material as THREE.ShaderMaterial
  neonMat.uniforms.uGain.value = 0
  const GATE_N = 56, SWIRL_N = 44
  const gateRing = pointsGeo(GATE_N), gateSwirl = pointsGeo(SWIRL_N), gateCore = pointsGeo(3)
  // the gate keeps its own colours: the neon wash that turns the atom red-orange does not touch it
  const ownColours = (m: THREE.ShaderMaterial) => ((m.uniforms.uWash = { value: 0 }), m)
  addPoints(root, gateRing, ownColours(look.pointsMat(2, 0)), 9)
  addPoints(root, gateSwirl, ownColours(look.pointsMat(0, 0)), 8)
  addPoints(root, gateCore, ownColours(look.pointsMat(0, 0)), 8)
  const skyMat = sky.material as THREE.ShaderMaterial
  const skyGlow0 = skyMat.uniforms.uGlow.value.clone() as THREE.Color
  const beamsMat = beams.material as THREE.ShaderMaterial
  const beams0 = beamsMat.uniforms.uCol.value.clone() as THREE.Color

  // ---- a haze over the whole screen: the cloud of the atom Tardi falls through, the flashes between the stops ----
  const veilMat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { uAmt: { value: 0 }, uCol: { value: new THREE.Color() }, uTime: U.uTime },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:
      GL +
      `uniform float uAmt, uTime; uniform vec3 uCol; varying vec2 vUv;
      void main(){ vec2 p=vUv*vec2(3.2,2.2);
        float n=fbm(p+vec2(uTime*.04,-uTime*.03)), m=fbm(p*1.9+vec2(-uTime*.05,uTime*.02)+4.);
        float c=.35+.65*n*(.6+.8*m);
        float a=clamp(uAmt*(.45+.75*c),0.,1.)*clamp(uAmt*1.4,0.,1.);
        gl_FragColor=vec4(uCol*(.75+.5*c),a); }`,
  })
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), veilMat)
  veil.frustumCulled = false
  veil.renderOrder = 100
  veil.name = 'haze'
  veil.visible = false
  top.add(veil)

  // ---- the zoom intro's own world (built last, so everything above keeps its random draws) ----
  const introWorld = createIntroWorld(look, { small })
  top.add(introWorld.root)
  introWorld.root.visible = false

  // ---- per frame ----
  const M4 = new THREE.Matrix4(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), Q0 = new THREE.Quaternion()
  let tm = 0, yaw = Math.PI, walk = 0, first = true, glowed = false
  let fogBase = P.fogDensity
  let baseFov = camera.fov
  const frame: Frame = {}
  let wasFalling = false
  const setAt = (mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, r: number) => mesh.setMatrixAt(i, M4.compose(V3.set(x, y, z), Q0, S3.set(r, r, r)))
  const fxOut = { bloom: [...P.post.bloom] as [number, number, number], grade: [...P.post.grade] as [number, number, number], ripple: [0, 0, 0.1, 0] as [number, number, number, number] }
  let objects = 0
  root.traverse((o) => {
    const r = o as THREE.Mesh
    if (r.isMesh || (o as THREE.Points).isPoints) objects++
  })

  const project: Projector = (p) => {
    V3.set(p[0], p[1], p[2]).applyMatrix4(camera.matrixWorldInverse)
    const depth = -V3.z
    if (depth <= 0.1) return null
    V3.applyMatrix4(camera.projectionMatrix)
    return [(V3.x * 0.5 + 0.5) * view.w, (-V3.y * 0.5 + 0.5) * view.h, depth]
  }

  const unit = new THREE.Vector3()
  const cast: Caster = (sx, sy) => {
    unit.set((sx / view.w) * 2 - 1, -(sy / view.h) * 2 + 1, 0.5).unproject(camera)
    const o = camera.position
    unit.sub(o).normalize()
    return { o: [o.x, o.y, o.z], d: [unit.x, unit.y, unit.z] }
  }
  const toCamera = (p: Vec3): Vec3 => {
    V3.set(p[0], p[1], p[2]).applyMatrix4(camera.matrixWorldInverse)
    return [V3.x, V3.y, V3.z]
  }

  function resize(w: number, h: number, dpr: number) {
    const aspect = w / h, v = viewFor(aspect)
    view.w = w
    view.h = h
    camera.aspect = aspect
    camera.fov = baseFov = v.fov
    follow.distance = v.distance
    view.tanH = Math.tan(THREE.MathUtils.degToRad(v.fov / 2))
    // the haze is a property of the air, not of how far back the camera sits
    fogBase = P.fogDensity * FOG_SCALE
    fog.density = fogBase
    camera.updateProjectionMatrix()
    U.uScale.value = (h * dpr) / (2 * view.tanH)
  }

  /** the lens: the burst widens it for a moment; anything else leaves it at the window's own */
  function setFov(f: number) {
    if (Math.abs(camera.fov - f) < 1e-4) return
    camera.fov = f
    camera.updateProjectionMatrix()
  }

  /** write one halo/core entry, or a dark one when `a` is 0 */
  const put = (g: THREE.BufferGeometry, i: number, x: number, y: number, z: number, c: number[], size: number, a: number) => {
    const at = g.attributes
    at.position.setXYZ(i, x, y, z)
    at.aCol.setXYZ(i, c[0], c[1], c[2])
    at.aSize.setX(i, size)
    at.aA.setX(i, a)
  }
  const flush = (g: THREE.BufferGeometry, from: number, n: number) => {
    const at = g.attributes
    for (let i = from; i < n; i++) at.aA.setX(i, 0)
    at.position.needsUpdate = at.aCol.needsUpdate = at.aSize.needsUpdate = at.aA.needsUpdate = true
  }
  const tetra = (p: Particle, k: number, out: Vec3) => {
    // a slowly tumbling alpha: spin about y, then a lean about x
    const a = tm * 1.1 + p.id, ca = Math.cos(a), sa = Math.sin(a), cx = Math.cos(0.6), sx = Math.sin(0.6)
    const v = TET[k], x1 = v[0] * ca + v[2] * sa, z1 = -v[0] * sa + v[2] * ca
    out[0] = x1
    out[1] = v[1] * cx - z1 * sx
    out[2] = v[1] * sx + z1 * cx
  }
  const T3: Vec3 = [0, 0, 0]
  const mixC = (a: number[], b: number[], k: number) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
  const sign = { minus: P.electron, plus: P.proton } as Record<string, number[]>

  function update(dt: number) {
    tm += dt * (reduced ? 0.35 : 1)
    U.uTime.value = tm
    const t = tm
    const tp = forge.tardi
    const { intro, finale } = drive

    // which of the drawn worlds this frame is: the zoom (and the landing in the cloud) in the intro's own world, then the fall through the atom, then play
    const phase = intro.phase
    const landing = phase === 'fall' && intro.u < LAND
    const inZoom = phase === 'zoom' || landing
    const u2 = phase === 'fall' && !landing ? (intro.u - LAND) / (1 - LAND) : 0
    const falling = phase === 'fall' && !landing
    const glow = finale.glow, gOpen = finale.open
    if (glow > 0 && !glowed) burst(fxRing, [0, 0, 0], NEON.light, 3, 46, 1.8, 1)
    glowed = glow > 0
    root.visible = !inZoom
    introWorld.root.visible = inZoom

    syncNucleus()
    syncElectrons()

    // orbitals: dim when empty, fuller with each electron, a flare when one arrives
    for (const id of ORBITAL_IDS) {
      const goal = GAIN.count[Math.min(2, forge.electrons[id])] * GAIN.boost[id] * (1 + 0.3 * glow) + pulse[id] * 1.1
      pulse[id] = Math.max(0, pulse[id] - dt * 1.4)
      gain[id] = first ? goal : gain[id] + (goal - gain[id]) * Math.min(1, dt * 6)
      // the dust and grains get the s boost; the big soft haze sprites would only wash out, so they follow the fill alone
      const base = gain[id] / GAIN.boost[id]
      gainMats[id].forEach((m, k) => (m.uniforms.uGain.value = k === 2 ? base * Math.min(1.3, GAIN.boost[id]) : gain[id]))
    }
    first = false

    // the nucleus: nucleons never sit still
    const breathe = 1 + 0.012 * Math.sin(t * 1.7), j = 0.018
    slots.forEach((s, i) => {
      const k = Math.min(1, dt * 6)
      s.pos[0] += (s.target[0] - s.pos[0]) * k
      s.pos[1] += (s.target[1] - s.pos[1]) * k
      s.pos[2] += (s.target[2] - s.pos[2]) * k
      s.grow = Math.min(1, s.grow + dt * 3)
      const g = 1 - (1 - s.grow) * (1 - s.grow)
      setAt(nuc, i, s.pos[0] * breathe + j * Math.sin(t * 7.1 + i * 1.9), s.pos[1] * breathe + j * Math.sin(t * 6.3 + i * 2.7), s.pos[2] * breathe + j * Math.cos(t * 6.7 + i * 1.3), NUCLEON_R * (0.35 + 0.65 * g))
    })
    nuc.instanceMatrix.needsUpdate = true
    {
      const N = slots.length, hs = 0.5 + 0.5 * Math.sqrt(Math.min(1, N / 12)), ha = haloG.attributes
      HALO.forEach(([c, size, al, x], i) => {
        const share = i === 2 ? Math.min(1, (2 * forge.protons) / Math.max(1, N)) : i === 3 ? Math.min(1, (2 * forge.neutrons) / Math.max(1, N)) : 1
        put(haloG, i, x * hs, 0, 0, glow > 0 ? mixC(c, NEON.light, glow) : c, size * hs * (1 + 0.3 * glow), al * share * (1 + 0.35 * glow))
      })
      ha.position.needsUpdate = ha.aCol.needsUpdate = ha.aSize.needsUpdate = ha.aA.needsUpdate = true
    }

    // placed electrons glide between likely positions and shimmer
    {
      const ec = P.electron
      elec.forEach((e, i) => {
        e.t += dt / e.d
        e.age += dt
        if (e.t >= 1) {
          e.t = 0
          e.a = e.b
          e.b = sampleOrbital(e.id, erng)
          e.d = erng.RR(0.8, 1.7)
        }
        const s = sstep(0, 1, e.t), x = e.a[0] + (e.b[0] - e.a[0]) * s, y = e.a[1] + (e.b[1] - e.a[1]) * s, z = e.a[2] + (e.b[2] - e.a[2]) * s
        const fl = 0.6 + 0.4 * Math.sin(t * 13 + i * 5) * Math.sin(t * 7.3 + i * 2), born = 1 + 1.6 * Math.max(0, 1 - e.age / 0.7)
        put(eG, i, x, y, z, DISC, ELECTRON_D * (1 + 0.5 * Math.max(0, 1 - e.age / 0.5)), 0.85 + 0.15 * fl)
        put(eH, i, x, y, z, [ec[0] * 0.5, ec[1] * 0.5, ec[2] * 0.5], 2.6 * born, 0.25 * fl)
      })
      flush(eG, elec.length, ECAP)
      flush(eH, elec.length, ECAP)
    }

    // free particles
    {
      let fi = 0, pi = 0, ti = 0, qi = 0
      const setting = tp.setting, aura = sign[setting] ?? P.electron
      for (const p of forge.particles) {
        if (pi >= FCAP) break
        const carried = p.state === 'carried', r = Math.hypot(p.pos[0], p.pos[1], p.pos[2])
        const bob = carried ? 1.5 + 0.08 * Math.sin(t * 3 + p.id) : 0
        const x = p.pos[0], y = p.pos[1] + bob, z = p.pos[2]
        // one that drifts close to the camera shrinks and fades instead of filling the screen
        const near = sstep(2.5, 8, Math.hypot(x - follow.pos[0], y - follow.pos[1], z - follow.pos[2]))
        const vis = sstep(FORGE.OUT_R, FORGE.OUT_R - 3.5, r) * (p.state === 'lost' ? 1 : sstep(0, 1, p.age)) * (carried ? 1 : near)
        const lift = p.pulled ? 1.7 : 1
        if (p.kind === 'p' || p.kind === 'n') {
          setAt(free, fi, x, y, z, FREE_R * vis)
          freeK.setX(fi, p.kind === 'n' ? 1 : 0)
          fi++
          put(haloF, pi, x, y, z, p.kind === 'n' ? P.neutron : P.proton, 3.8 * vis, 0.4 * vis * lift)
          put(coreF, pi, x, y, z, P.motes, 0.01, 0)
        } else if (p.kind === 'a') {
          for (let k = 0; k < 4; k++) {
            tetra(p, k, T3)
            setAt(free, fi, x + T3[0], y + T3[1], z + T3[2], ALPHA_R * vis)
            freeK.setX(fi, k % 2)
            fi++
          }
          put(haloF, pi, x, y, z, FREE.alpha, 6 * vis, 0.5 * vis * lift)
          put(coreF, pi, x, y, z, P.motes, 0.01, 0)
          // a streak behind a drifting alpha, so a stray one shows which way it is going
          if (p.state === 'drift' && !p.pulled) {
            const sp = Math.hypot(p.vel[0], p.vel[1], p.vel[2]) || 1
            for (let k = 1; k <= 4 && ti < FCAP * 4; k++, ti++) put(trailF, ti, x - (p.vel[0] / sp) * k * 0.7, y - (p.vel[1] / sp) * k * 0.7, z - (p.vel[2] / sp) * k * 0.7, FREE.alpha, (1.9 - k * 0.3) * vis, (0.5 - k * 0.1) * vis)
          }
        } else {
          put(haloF, pi, x, y, z, P.electron, 2.6 * vis, 0.2 * vis * lift)
          put(coreF, pi, x, y, z, DISC, ELECTRON_D * vis, 0.95 * vis)
        }
        pi++
        // dots stream along the pull, toward Tardi
        if (p.pulled && p.state === 'drift') {
          for (let j = 0; j < 7 && qi < 64; j++, qi++) {
            const u = (j / 7 + t * 1.4) % 1
            put(pullF, qi, p.pos[0] + (tp.pos[0] - p.pos[0]) * u, p.pos[1] + (tp.pos[1] - p.pos[1]) * u, p.pos[2] + (tp.pos[2] - p.pos[2]) * u, aura, 0.5, 0.55 * Math.sin(u * Math.PI))
          }
        }
      }
      free.count = fi
      free.instanceMatrix.needsUpdate = true
      freeK.needsUpdate = true
      flush(haloF, pi, FCAP)
      flush(coreF, pi, FCAP)
      flush(trailF, ti, FCAP * 4)
      flush(pullF, qi, 64)
    }

    // Tardi: where the forge puts it, facing the way it moves (or toward the nucleus at rest). In the zoom he floats at the
    // origin of the intro's world; in the fall he drifts down to where play begins; at the exit he goes in and shrinks.
    let px = tp.pos[0], py = tp.pos[1], pz = tp.pos[2], tScale = TARDI_SCALE
    if (falling) py += FALL_HEIGHT * Math.pow(1 - u2, 2.2)
    if (finale.exit && (finale.state === 'through' || finale.state === 'done')) {
      const e = ease(finale.through), ex = finale.exit
      px += (ex[0] - px) * e
      py += (ex[1] - py) * e
      pz += (ex[2] - pz) * e
      tScale *= 1 - 0.9 * e
    }
    if (inZoom) {
      // floating in the water of the drop, in 3/4 view
      yaw = -0.75 + 0.18 * Math.sin(t * 0.45)
      walk += dt * 0.4
      pivot.position.set(0, Math.sin(t * 0.7) * 0.14, 0)
      pivot.rotation.set(0.08 * Math.sin(t * 0.5), yaw, 0.07 * Math.sin(t * 0.6))
      pivot.scale.setScalar(ZOOM_TARDI)
      tardi.update({ x: 0, y: 0, vx: 0, vy: 0, hh: 0.4, face: 1, curl: false, inLiquid: true, walk, flash: 0 }, dt, t)
    } else {
      const vx = tp.vel[0] + tp.kick[0] * 0.3, vy = tp.vel[1] + tp.kick[1] * 0.3, vz = tp.vel[2] + tp.kick[2] * 0.3
      const speed = Math.hypot(vx, vy, vz), flat = Math.hypot(vx, vz), curled = tp.setting === 'tun'
      const goal = flat > 0.5 ? Math.atan2(-vz, vx) : Math.atan2(pz, -px)
      let d = goal - yaw
      d -= Math.PI * 2 * Math.round(d / (Math.PI * 2))
      yaw += d * Math.min(1, dt * (falling ? 1.5 : 6))
      walk += dt * (0.367 + speed * 0.1)
      pivot.position.set(px, py + Math.sin(t * 0.7) * (curled ? 0.04 : 0.16), pz)
      pivot.rotation.set(0.1 * Math.sin(t * 0.5), yaw, -THREE.MathUtils.clamp(vy * 0.04, -0.3, 0.3) + 0.07 * Math.sin(t * 0.6))
      pivot.scale.setScalar(tScale)
      tardi.update({ x: 0, y: 0, vx: curled ? 0 : speed, vy: 0, hh: 0.4, face: 1, curl: curled, inLiquid: falling, walk, flash: tp.flash }, dt, t)
    }
    {
      // the charge halo: gold for –, blue for +, a faint warm glow otherwise (none in the intro)
      const on = setting2(tp.setting), pul = 1 + 0.12 * Math.sin(t * 5), shown = phase === 'done' ? 1 - ease(finale.through) : 0
      put(auraG, 0, px, py, pz, on ?? P.electron, (on ? 7 : 4) * pul, (on ? 0.34 : 0.07) * shown)
      put(auraG, 1, px, py, pz, on ?? P.electron, (on ? 3.2 : 2) * pul, (on ? 0.5 : 0.1) * shown)
      const aa = auraG.attributes
      aa.position.needsUpdate = aa.aCol.needsUpdate = aa.aSize.needsUpdate = aa.aA.needsUpdate = true
      // where Tardi is headed, when it is going to a place
      const f = tp.fly
      if (f && f.target.type !== 'particle' && phase === 'done') put(markG, 0, f.pos[0], f.pos[1], f.pos[2], FREE.marker, 1.5 + 0.3 * Math.sin(t * 7), 0.8)
      else put(markG, 0, 0, 0, 0, FREE.marker, 1, 0)
      const ma = markG.attributes
      ma.position.needsUpdate = ma.aCol.needsUpdate = ma.aSize.needsUpdate = ma.aA.needsUpdate = true
    }

    writeFx(fxG, fx, dt)
    writeFx(fxRingG, fxRing, dt)

    // the far layer drifts on its own, so the background has motion even when the orbit stops
    far.rotation.y = t * 0.006
    far.rotation.x = Math.sin(t * 0.03) * 0.03

    // ---- the neon glow: the whole atom turns the red-orange of a neon sign, light floods the haze, the bloom lifts ----
    neonMat.uniforms.uGain.value = glow
    skyMat.uniforms.uGlow.value.setRGB(...(mixC([skyGlow0.r, skyGlow0.g, skyGlow0.b], NEON.light.map((x) => x * 0.45), glow) as Vec3))
    beamsMat.uniforms.uCol.value.setRGB(...(mixC([beams0.r, beams0.g, beams0.b], NEON.light.map((x) => x * 0.1), glow) as Vec3))
    for (let i = 0; i < 3; i++) {
      fxOut.bloom[i] = P.post.bloom[i] + (NEON.post.bloom[i] - P.post.bloom[i]) * glow
      fxOut.grade[i] = P.post.grade[i] + (NEON.post.grade[i] - P.post.grade[i]) * glow
    }

    // ---- the camera, the fog, the haze over the screen ----
    let veilAmt = 0
    if (inZoom) {
      wasFalling = false
      const fr = introWorld.update(intro.pv, phase === 'fall' ? intro.u : 0, dt, camera, camera.aspect)
      // the burst into the cloud punches the lens wide for a moment
      setFov(baseFov * (1 + fr.punch))
      fxOut.ripple[0] = fr.ripple[0]
      fxOut.ripple[1] = fr.ripple[1]
      fxOut.ripple[2] = fr.ripple[2]
      fxOut.ripple[3] = fr.ripple[3]
      fog.color.copy(fr.fogCol)
      fog.density = fr.fogDensity
      U.uWash.value = fr.wash
      U.uWashCol.value.copy(fr.washCol)
      veilAmt = fr.veil
      veilMat.uniforms.uCol.value.copy(fr.veilCol)
      if (phase === 'fall') intro.fallView = STOPS[2].view * (1 - 0.82 * surge(intro.u / LAND))
    } else {
      setFov(baseFov)
      fxOut.ripple[0] = 0
      const s = falling ? ease(u2) : 1, k = 1 - s
      // the follow view trails Tardi; in the fall it starts higher and farther back, looking down at the nucleus, and settles into play's own view
      Object.assign(frame, askFrame)
      if (falling) {
        if (!wasFalling) follow.snap()
        frame.stretch = 1 + 0.5 * k
        frame.rise = 5 * k
        frame.aim = [0, 0, 0]
        frame.w = 0
      } else {
        frame.stretch = 1
        frame.rise = 0
      }
      wasFalling = falling
      follow.update(dt, [px, py, pz], frame)
      follow.place(camera)
      if (falling) intro.fallView = 2 * view.tanH * Math.min(1, camera.aspect) * Math.hypot(camera.position.x - px, camera.position.y - py, camera.position.z - pz) * M_PER_UNIT
      const fc = mixC(P.fog, NEON.fog, glow)
      if (falling) mixC(FALL_FOG, P.fog, s).forEach((v, i) => (fc[i] = v))
      fog.color.setRGB(fc[0], fc[1], fc[2])
      fog.density = fogBase * (1 + 1.1 * k * k * k) * (1 + 0.8 * glow)
      U.uWash.value = glow * 0.8
      U.uWashCol.value.setRGB(NEON.light[0] * 0.7, NEON.light[1] * 0.7, NEON.light[2] * 0.7)
      if (falling) {
        veilAmt = 0.8 * (1 - sstep(0, 0.06, u2))
        veilMat.uniforms.uCol.value.setRGB(0.7, 0.42, 0.14)
      }
    }
    veilMat.uniforms.uAmt.value = veilAmt
    veil.visible = veilAmt > 0.003
    camera.updateMatrixWorld()
    tardi.setView(camera)
    nucMat.uniforms.uL.value.copy(nucLight).transformDirection(camera.matrixWorldInverse)

    // ---- the gate: a ring of light, a swirl falling into it, a hot core. It faces the camera. ----
    {
      const ex = finale.exit, o = gOpen, ft = ease(finale.through)
      const ce = camera.matrixWorld.elements
      const rx = ce[0], ry = ce[1], rz = ce[2], ux = ce[4], uy = ce[5], uz = ce[6]
      const on = !!ex && o > 0.001 && !inZoom
      const ox = ex ? ex[0] : 0, oy = ex ? ex[1] : 0, oz = ex ? ex[2] : 0
      const R = GATE_R * (0.25 + 0.75 * o) * (1 + 0.04 * Math.sin(t * 3))
      for (let i = 0; i < GATE_N; i++) {
        const a = (i / GATE_N) * Math.PI * 2 + t * 0.3, c = Math.cos(a) * R, s = Math.sin(a) * R, fl = 0.7 + 0.3 * Math.sin(t * 5 + i * 1.7)
        put(gateRing, i, ox + rx * c + ux * s, oy + ry * c + uy * s, oz + rz * c + uz * s, NEON.hot, 0.34 * (0.7 + 0.5 * fl), on ? 0.95 * o : 0)
      }
      for (let i = 0; i < SWIRL_N; i++) {
        // a spiral that turns inward, dots drifting in as they fade
        const k = (i / SWIRL_N + t * 0.22) % 1, a = k * 7 + t * 1.2 + i, rr = R * (0.95 - 0.85 * k), c = Math.cos(a) * rr, s = Math.sin(a) * rr
        put(gateSwirl, i, ox + rx * c + ux * s, oy + ry * c + uy * s, oz + rz * c + uz * s, NEON.light, 0.55 * (1 - 0.5 * k), on ? 0.6 * o * Math.sin(k * Math.PI) : 0)
      }
      const boom = 1 + 3.5 * ft
      put(gateCore, 0, ox, oy, oz, NEON.light, 13 * o * boom, on ? 0.5 * o : 0)
      put(gateCore, 1, ox, oy, oz, NEON.hot, 4.4 * o * boom, on ? 0.8 * o : 0)
      put(gateCore, 2, ox, oy, oz, NEON.hot, 1.5 * o * boom, on ? 1 : 0)
      for (const gg of [gateRing, gateSwirl, gateCore]) {
        const at = gg.attributes
        at.position.needsUpdate = at.aCol.needsUpdate = at.aSize.needsUpdate = at.aA.needsUpdate = true
      }
    }
  }
  const setting2 = (s: string) => (s === 'minus' ? P.electron : s === 'plus' ? P.proton : null)

  return {
    root: top,
    fog,
    get time() {
      return tm
    },
    resize,
    project,
    cast,
    toCamera,
    update,
    orbitals,
    objects,
    fx: fxOut,
    get exit() {
      const fin = drive.finale
      return fin.exit && fin.open > 0.3 ? fin.exit : null
    },
    dispose: offEvents,
  }
}
