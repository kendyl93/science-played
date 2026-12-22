import * as THREE from 'three'
import { GL, Look, addBeams, addCloud, addPoints, addSkyDome, createTardi, fogU, makeRng, pointsGeo, sstep, type Rng } from '../../look'
import type { Orbit } from './orbit'
import { framingDistance } from './orbit'
import { color, DUST, HAZE, HAZE_SHARE, PALETTE } from './palette'
import { CARBON, DUST_SHARE, NUCLEON_R, dustPoint, packNucleus, sampleOrbital, type OrbitalId, type Vec3 } from './sim/atom'

/** the camera's vertical field of view; the Stage sets it on the camera */
export const FOV = 38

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
  /** draw one frame: nucleus, electrons, Tardi, the far layer, then the camera from the orbit */
  update(dt: number): void
  readonly orbitals: Record<OrbitalId, OrbitalView>
  /** how many things the scene draws, for scripted checks */
  readonly objects: number
}

/** where Tardi floats: beside the +x lobe, a little toward the camera's side */
const TARDI_AT: Vec3 = [7.2, 2.6, 3.0]
/** Tardi's body is built for a 0.8 scale; the atom is bigger than Matter 1's box */
const TARDI_SCALE = 1.19

const dirOn = (r: Rng): Vec3 => {
  const z = r.RR(-1, 1), t = r.RR(0, Math.PI * 2), q = Math.sqrt(1 - z * z)
  return [q * Math.cos(t), q * Math.sin(t), z]
}

/**
 * Builds the drawn world of Into the atom from the shared look: the carbon nucleus, the five orbitals as probability
 * dust, six electrons, an amber haze with light falling through, faint distant atoms and Tardi floating by a lobe.
 * The camera is driven here from the `Orbit`.
 */
export function createMatter2World(opts: { small: boolean; reduced: boolean }, camera: THREE.PerspectiveCamera, orbit: Orbit): Matter2World {
  const look = new Look(opts)
  const { small, reduced, RR, u: U } = look
  const root = new THREE.Group()
  const add = <T extends THREE.Object3D>(o: T) => (root.add(o), o)
  const Q = small ? 0.45 : 1 // the particle budget
  const P = PALETTE

  const fog = new THREE.FogExp2(color(P.fog), P.fogDensity)
  addSkyDome(look, root, {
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

  // ---- nucleus: carbon-12, 6 protons (blue, each with a "+") and 6 neutrons (red). Its own random source keeps it the same on every device. ----
  const nucleus = packNucleus(makeRng(12), CARBON.protons, CARBON.neutrons)
  const NN = nucleus.pos.length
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
  const nucGeo = new THREE.IcosahedronGeometry(1, small ? 3 : 4)
  nucGeo.setAttribute('aK', new THREE.InstancedBufferAttribute(Float32Array.from(nucleus.kind), 1))
  const nuc = new THREE.InstancedMesh(nucGeo, nucMat, NN)
  nuc.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  nuc.frustumCulled = false
  nuc.renderOrder = 5
  nuc.name = 'nucleus'
  add(nuc)
  // a two-tone halo: warm over the whole nucleus, blue on the protons' side and red on the neutrons'
  {
    const g = pointsGeo(4), a = g.attributes
    const set = (i: number, c: number[], s: number, al: number, x: number) => {
      a.position.setXYZ(i, x, 0, 0)
      a.aCol.setXYZ(i, c[0], c[1], c[2])
      a.aSize.setX(i, s)
      a.aA.setX(i, al)
    }
    set(0, P.nucleusGlow, 9, 0.55, 0)
    set(1, P.nucleusGlow, 4.2, 0.9, 0)
    set(2, P.proton, 6, 0.25, 0.4)
    set(3, P.neutron, 6, 0.25, -0.4)
    addPoints(root, g, look.pointsMat(0, 0), 1)
  }
  const nucLight = new THREE.Vector3(-0.4, 0.8, 0.5)

  // ---- electrons: carbon's six, each gliding between likely places in its orbital ----
  const elec = CARBON.electrons.map((id) => ({ id, a: sampleOrbital(id, look), b: sampleOrbital(id, look), t: RR(0, 1), d: RR(0.9, 1.8) }))
  const eG = pointsGeo(elec.length * 2)
  addPoints(root, eG, look.pointsMat(2, 0), 7)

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
  addBeams(look, root, {
    n: 9, dir: [0.18, -1, 0.12], color: P.beams.color, length: [45, 70], width: [1.5, 4.5], spread: 13, motes: Math.round(900 * Q), moteColor: P.beams.moteColor,
  })

  // ---- Tardi, shrunk and floating beside a p lobe ----
  const tardi = createTardi(look)
  const pivot = add(new THREE.Group())
  pivot.scale.setScalar(TARDI_SCALE)
  pivot.add(tardi.root)

  // ---- per frame ----
  const M4 = new THREE.Matrix4(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), Q0 = new THREE.Quaternion()
  let tm = 0
  const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  const setNucleon = (i: number, x: number, y: number, z: number) => nuc.setMatrixAt(i, M4.compose(V3.set(x, y, z), Q0, S3.set(NUCLEON_R, NUCLEON_R, NUCLEON_R)))
  let objects = 0
  root.traverse((o) => {
    const r = o as THREE.Mesh
    if (r.isMesh || (o as THREE.Points).isPoints) objects++
  })

  function resize(w: number, h: number, dpr: number) {
    const aspect = w / h
    camera.aspect = aspect
    camera.fov = FOV
    orbit.distance = framingDistance(aspect, FOV)
    fog.density = (P.fogDensity * 32) / orbit.distance
    camera.updateProjectionMatrix()
    U.uScale.value = (h * dpr) / (2 * tanH)
  }

  function update(dt: number) {
    tm += dt * (reduced ? 0.35 : 1)
    U.uTime.value = tm
    const t = tm

    // the nucleus: nucleons never sit still
    const breathe = 1 + 0.012 * Math.sin(t * 1.7), j = 0.018
    for (let i = 0; i < NN; i++) {
      const p = nucleus.pos[i]
      setNucleon(i, p[0] * breathe + j * Math.sin(t * 7.1 + i * 1.9), p[1] * breathe + j * Math.sin(t * 6.3 + i * 2.7), p[2] * breathe + j * Math.cos(t * 6.7 + i * 1.3))
    }
    nuc.instanceMatrix.needsUpdate = true

    // electrons glide between likely positions and shimmer
    const ea = eG.attributes, ec = P.electron
    elec.forEach((e, i) => {
      e.t += dt / e.d
      if (e.t >= 1) {
        e.t = 0
        e.a = e.b
        e.b = sampleOrbital(e.id, look)
        e.d = RR(0.8, 1.7)
      }
      const s = sstep(0, 1, e.t), x = e.a[0] + (e.b[0] - e.a[0]) * s, y = e.a[1] + (e.b[1] - e.a[1]) * s, z = e.a[2] + (e.b[2] - e.a[2]) * s
      const fl = 0.6 + 0.4 * Math.sin(t * 13 + i * 5) * Math.sin(t * 7.3 + i * 2)
      ea.position.setXYZ(i * 2, x, y, z)
      ea.aCol.setXYZ(i * 2, ec[0], ec[1], ec[2])
      ea.aSize.setX(i * 2, 0.55)
      ea.aA.setX(i * 2, 0.75 + 0.25 * fl)
      ea.position.setXYZ(i * 2 + 1, x, y, z)
      ea.aCol.setXYZ(i * 2 + 1, ec[0] * 0.5, ec[1] * 0.5, ec[2] * 0.5)
      ea.aSize.setX(i * 2 + 1, 2.2)
      ea.aA.setX(i * 2 + 1, 0.35 * fl)
    })
    ea.position.needsUpdate = ea.aCol.needsUpdate = ea.aSize.needsUpdate = ea.aA.needsUpdate = true

    // Tardi floats beside the +x lobe, paddling slowly
    pivot.position.set(TARDI_AT[0] + Math.sin(t * 0.4) * 0.15, TARDI_AT[1] + Math.sin(t * 0.7) * 0.22, TARDI_AT[2] + Math.cos(t * 0.33) * 0.12)
    pivot.rotation.set(0.15 * Math.sin(t * 0.5), Math.PI - 0.05 + 0.12 * Math.sin(t * 0.27), -0.25 + 0.08 * Math.sin(t * 0.6))
    tardi.update({ x: 0, y: 0, vx: 0.3, vy: 0, hh: 0.4, face: 1, curl: false, inLiquid: false, walk: t * 0.367, flash: 0 }, dt, t)

    // the far layer drifts on its own, so the background has motion even when the orbit stops
    far.rotation.y = t * 0.006
    far.rotation.x = Math.sin(t * 0.03) * 0.03

    orbit.place(camera)
    camera.updateMatrixWorld()
    tardi.setView(camera)
    nucMat.uniforms.uL.value.copy(nucLight).transformDirection(camera.matrixWorldInverse)
  }

  return {
    root,
    fog,
    get time() {
      return tm
    },
    resize,
    update,
    orbitals,
    objects,
  }
}
