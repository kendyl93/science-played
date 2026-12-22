import * as THREE from 'three'
import {
  GL, Look, addAtmosphere, addBokeh, addDust, addForegroundMotes, addLightShafts, addPoints, blobRock, clamp, createCrystals, createSeabed, createTardi,
  fogU, lin, makeBolt, makeTrails, pointsGeo, regenBolt, sstep, trailBuild, trailPush,
} from '../../look'
import { SC, THEME, TINT } from './palette'
import { TM } from './sim/argon'
import { updraftOn } from './sim/heat'
import { A, COLS, COL_X0, COL_X1, DOOR, EXIT_TOP, HT, LADDER, LEDGE_TOP, N, ROWS, W, type LeverId } from './sim/level'
import { Sim, START } from './sim/state'

export interface Matter1World {
  /** everything the mission draws; add it to the scene */
  root: THREE.Group
  fog: THREE.FogExp2
  /** look time of this frame, for the post pass */
  readonly time: number
  /** call when the canvas size or pixel ratio changes */
  resize(width: number, height: number, dpr: number): void
  /** draw one frame: atoms, ice, pool, trails, lights, levers, door, lightning, Tardi, camera */
  update(sim: Sim, dt: number, x: number, rdt: number): void
  /** ease the mood colour toward the state the argon is in */
  tint(mood: keyof typeof TINT, dt: number): void
  /** world point to screen pixels (for labels) */
  project(x: number, y: number): [number, number]
}

interface LeverView {
  pivot: THREE.Group
  knobMat: THREE.MeshBasicMaterial
  tint: THREE.Color
  halo: THREE.BufferAttribute | THREE.InterleavedBufferAttribute
}

/**
 * Builds the drawn world of Into the states of matter from the shared look and the mission's layout, and
 * redraws it from the sim every frame. The camera is driven here too: a side view with a slow sway.
 */
export function createMatter1World(opts: { small: boolean; reduced: boolean }, camera: THREE.PerspectiveCamera, sim: Sim): Matter1World {
  const look = new Look(opts)
  const { small, reduced, RR, rnd, u: U } = look
  const root = new THREE.Group()
  const atm = addAtmosphere(look, root, THEME)
  const add = <T extends THREE.Object3D>(o: T) => (root.add(o), o)

  // mission lights
  const atomLight = add(new THREE.PointLight(0xffffff, 10, 0, 1.6)); atomLight.position.set(12, 6, 3.5)
  const doorLight = add(new THREE.PointLight(lin(0.2, 0.8, 0.9), 6, 0, 2)); doorLight.position.set(29.2, 15.4, 1.2)
  const plateLight = add(new THREE.PointLight(lin(1, 0.45, 0.1), 0, 0, 2)); plateLight.position.set((COL_X0 + COL_X1) / 2, 1, 2)
  const burnLight = add(new THREE.PointLight(lin(1, 0.45, 0.1), 0, 0, 2)); burnLight.position.set(W / 2, 0.5, 3)

  // ---- rocks: the walls and ledges are pressed onto the physics tiles; the rest is far-away set dressing ----
  const rockFG = look.rockMat(), rockBG = look.rockMat({ caus: 0.5, rim: 1.5, speck: 0.8 })
  const DET = small ? 4 : 5
  for (const g of [
    blobRock([-4, 10, -1.6], [4.05, 13.5, 3], 1, { disp: 0.9, flatR: 0, detail: DET }), // left wall
    blobRock([1.85, 2.9, -0.6], [2.55, 4.25, 1.95], 2, { disp: 0.75, flatTop: LEDGE_TOP, flatR: 6 * A + 0.02, p: 0.42, detail: DET }), // start ledge
    blobRock([W + 4, 10, -1.6], [4.05, 13.5, 3], 3, { disp: 0.9, flatL: W, detail: DET }), // right wall
    blobRock([27.3, 13.45, -0.55], [3.05, 0.66, 1.9], 4, { disp: 0.3, flatTop: EXIT_TOP, flatL: 35 * A - 0.05, flatBot: 12.85, p: 0.5, detail: DET }), // exit shelf
    blobRock([4, HT + 4.4, -2], [12, 5, 4], 5, { disp: 1.6, p: 0.7, flatBot: HT, detail: DET }), // ceiling
    blobRock([17, HT + 4.6, -3], [9, 5, 4], 14, { disp: 1.6, p: 0.7, flatBot: HT, detail: DET }),
    blobRock([28, HT + 4.2, -2], [10, 5, 4], 15, { disp: 1.6, p: 0.7, flatBot: HT, detail: DET }),
  ])
    add(new THREE.Mesh(g, rockFG))
  for (const g of [
    blobRock([-13, 5, -18], [9, 9, 3], 6, { disp: 2.2, p: 0.8, detail: 4 }),
    blobRock([44, 6, -20], [9, 10, 3], 8, { disp: 2.2, p: 0.8, detail: 4 }),
    blobRock([-20, 0, -46], [22, 12, 5], 9, { disp: 4, p: 0.9, detail: 4 }),
    blobRock([16, -2, -52], [20, 9, 5], 12, { disp: 4, p: 0.9, detail: 4 }),
    blobRock([50, 1, -48], [22, 14, 5], 13, { disp: 4, p: 0.9, detail: 4 }),
    blobRock([33, 2, -12], [2.2, 5.5, 2], 7, { disp: 0.8, p: 0.7, detail: 3 }),
    blobRock([27.5, 5.5, -9], [1.8, 8, 1.4], 16, { disp: 0.7, p: 0.6, detail: 3 }), // pillar far behind the exit shelf, fogged
    blobRock([-7, -3.2, 11], [8, 3.6, 2.4], 10, { disp: 1, p: 0.8, detail: 4 }),
    blobRock([37, -3.6, 12], [8, 3.4, 2.4], 11, { disp: 1, p: 0.8, detail: 4 }),
  ])
    add(new THREE.Mesh(g, rockBG))

  // ---- terrain, depth layers and motes (order matters: they share the look's random source) ----
  add(createSeabed(look, { playWidth: W }))
  add(createCrystals(look, [[-7, -8, 7], [16.5, -7, 8], [25, -10, 8], [8, -12, 6], [36, -9, 8], [13, -19, 10], [-12, -20, 8], [44, -18, 8], [27, -24, 10], [-1.2, 4.4, 4], [34, 4.8, 4]]))
  addDust(look, root, { x: [-22, 52], y: [-4, 26], z: [-30, 18] })
  addBokeh(look, root, { x: [-30, 60], y: [-2, 24], z: [-48, -9] }, SC)
  const fgMotes = addForegroundMotes(look, root)
  addLightShafts(look, root, [[-1, 7, -3, 3.5], [5, 12, -7, 5], [11, 19, -15, 4], [-8, 15, -22, 6], [17, 9, -5, 2.4], [24, 20, -26, 7], [2, 5, 4, 2.2]])

  // ---- heat glows: burner/freezer wash from the floor, hot plate vents, convection column ----
  const heatU = { uTime: U.uTime, uCol: { value: lin(0, 0, 0) }, ...fogU() }
  {
    const g = new THREE.PlaneGeometry(W, HT)
    g.translate(W / 2, HT / 2, -1.3)
    const m = new THREE.ShaderMaterial({
      uniforms: heatU, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: GL + `varying vec2 vW; varying float vF; void main(){ vW=position.xy; vec4 mv=modelViewMatrix*vec4(position,1.); vF=fogF(-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: GL + `uniform float uTime; uniform vec3 uCol; varying vec2 vW; varying float vF;
      void main(){ float k=exp(-vW.y*.32)*(.75+.25*fbm(vW*.4+vec2(0.,-uTime*.3)));
        gl_FragColor=vec4(uCol*k*.16*(1.-vF),1.); }`,
    })
    const mesh = add(new THREE.Mesh(g, m))
    mesh.renderOrder = 1
  }
  const plateU = { uTime: U.uTime, uHeat: { value: 0 }, ...fogU() }
  {
    add(new THREE.Mesh(
      blobRock([(COL_X0 + COL_X1) / 2, -0.12, 0], [(COL_X1 - COL_X0) / 2, 0.2, 1.05], 21, { disp: 0.05, flatTop: 0.03, p: 0.3, detail: 4 }),
      look.rockMat({ rim: 1.4, speck: 0.3, base: [0.05, 0.04, 0.04] }),
    ))
    const g = new THREE.PlaneGeometry(COL_X1 - COL_X0, 0.3)
    g.translate((COL_X0 + COL_X1) / 2, -0.1, 1.1)
    const m = new THREE.ShaderMaterial({
      uniforms: plateU, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: GL + `varying vec2 vW, vUv; varying float vF; void main(){ vUv=uv; vW=position.xy; vec4 mv=modelViewMatrix*vec4(position,1.); vF=fogF(-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: GL + `uniform float uTime, uHeat; varying vec2 vW, vUv; varying float vF;
      void main(){ float cr=pow(1.-abs(sin(vW.x*3.1+fbm(vW*2.)*3.)),8.); float e=smoothstep(0.,.08,vUv.x)*smoothstep(1.,.92,vUv.x);
        vec3 c=vec3(1.8,.55,.08)*(cr*.9+.25)*(.8+.2*sin(uTime*3.+vW.x*2.))*e;
        gl_FragColor=vec4(c*uHeat*(1.-vF),1.); }`,
    })
    add(new THREE.Mesh(g, m))
  }
  const colU = { uTime: U.uTime, uA: { value: 0 }, ...fogU() }
  {
    const g = new THREE.PlaneGeometry(COL_X1 - COL_X0 + 0.6, HT)
    g.translate((COL_X0 + COL_X1) / 2, HT / 2, -0.9)
    const m = new THREE.ShaderMaterial({
      uniforms: colU, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: GL + `varying vec2 vUv, vW; varying float vF; void main(){ vUv=uv; vW=position.xy; vec4 mv=modelViewMatrix*vec4(position,1.); vF=fogF(-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: GL + `uniform float uTime, uA; varying vec2 vUv, vW; varying float vF;
      void main(){ float x=vUv.x, edge=smoothstep(0.,.25,x)*smoothstep(1.,.75,x);
        float n=fbm(vec2(vW.x*1.6, vW.y*.55-uTime*1.4)), s=pow(n,2.2)*1.6;
        float rise=pow(1.-abs(sin(vW.y*1.3-uTime*3.+vW.x*.4)),14.)*.35;
        vec3 c=mix(vec3(1.9,.5,.1),vec3(1.9,.2,.14),vUv.y)*(edge*(.1+.22*s+rise*1.6)*(1.-vUv.y*.4));
        c+=vec3(1.4,.4,.1)*(exp(-x*40.)+exp(-(1.-x)*40.))*.08;
        c+=vec3(1.6,.45,.1)*exp(-vW.y*1.2)*edge*.15;
        gl_FragColor=vec4(c*uA*(1.-vF),1.); }`,
    })
    const mesh = add(new THREE.Mesh(g, m))
    mesh.renderOrder = 2
  }

  // ---- ladder: dark stalks with glowing rungs ----
  {
    const stalk = look.rockMat({ rim: 2.2, speck: 0.4, caus: 0.4 })
    for (const lx of [LADDER.x0 + 0.06, LADDER.x1 - 0.06]) {
      const s = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, LEDGE_TOP, 7), stalk))
      s.position.set(lx, LEDGE_TOP / 2, 0.65)
    }
    const rungMat = new THREE.MeshBasicMaterial({ color: lin(0.12, 0.75, 0.68) })
    for (let y = 0.4; y < LEDGE_TOP; y += 0.6) {
      const r = add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, LADDER.x1 - LADDER.x0, 6), rungMat))
      r.rotation.z = Math.PI / 2
      r.position.set((LADDER.x0 + LADDER.x1) / 2, y, 0.65)
    }
  }

  // ---- exit: portal membrane in the right wall + electrodes ----
  const DOOR_P = new THREE.Vector3(DOOR.c * A + 0.1, ((DOOR.r0 + DOOR.r1 + 1) / 2) * A, -0.3)
  const doorU = { uTime: U.uTime, uOpen: { value: 0 }, uGlow: { value: lin(0.15, 0.75, 0.85) }, ...fogU() }
  {
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.22, 18, 56), look.rockMat({ rim: 1.6 })))
    ring.position.copy(DOOR_P)
    const mem = add(new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 56),
      new THREE.ShaderMaterial({
        uniforms: doorU, fog: true,
        vertexShader: GL + `varying vec2 vUv; varying float vF; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=fogF(-mv.z); gl_Position=projectionMatrix*mv; }`,
        fragmentShader: GL + `uniform float uTime, uOpen; uniform vec3 uGlow; varying vec2 vUv; varying float vF;
        void main(){ vec2 p=vUv*2.-1.; float r=length(p), a=atan(p.y,p.x);
          float veins=pow(1.-abs(sin(a*6.+r*5.-uTime*.5+fbm(p*2.5+uTime*.05)*4.)),10.);
          vec3 c=vec3(.006,.02,.03)+uGlow*veins*.35*(1.-r*.4)+uGlow*exp(-(1.-r)*9.)*.9;
          float hr=uOpen*.85; float hole=smoothstep(hr,hr-.14,r);
          c=mix(c,uGlow*(2.2-1.2*r)+vec3(.6),hole*step(.01,uOpen));
          gl_FragColor=vec4(mix(c,fogColor,vF),1.); }`,
      }),
    ))
    mem.position.copy(DOOR_P).add(new THREE.Vector3(0, 0, -0.05))
  }
  const doorRimMat = new THREE.MeshBasicMaterial({ color: lin(0.4, 2, 2.2) })
  const doorRim = add(new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.035, 8, 64), doorRimMat))
  doorRim.position.copy(DOOR_P).add(new THREE.Vector3(0, 0, 0.12))
  const orbs: THREE.Vector3[] = []
  const orbMat = new THREE.MeshBasicMaterial({ color: lin(2, 1.1, 0.45) }), ringMat = new THREE.MeshBasicMaterial({ color: lin(1.6, 0.9, 0.35) })
  for (const ex of [26.75, 28.15]) {
    const post = add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 1.15, 10), look.rockMat({ rim: 2, speck: 0 })))
    post.position.set(ex, EXIT_TOP + 0.55, 0.2)
    for (const y of [0.35, 0.7]) {
      const t = add(new THREE.Mesh(new THREE.TorusGeometry(0.13 - y * 0.04, 0.022, 6, 24), ringMat))
      t.rotation.x = Math.PI / 2
      t.position.set(ex, EXIT_TOP + y, 0.2)
    }
    const o = add(new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 14), orbMat))
    o.position.set(ex, EXIT_TOP + 1.25, 0.2)
    orbs.push(o.position)
  }

  // ---- levers: rock pedestal, metal stick, glowing knob (heat orange, cool blue) ----
  const leverViews = {} as Record<LeverId, LeverView>
  for (const l of sim.levers) {
    const g = new THREE.Group()
    g.position.set(l.wall ? W - 0.35 : l.x, l.y, 0.5)
    const tint = l.kind === 'heat' ? lin(2.4, 0.85, 0.2) : l.kind === 'cool' ? lin(0.35, 1.25, 2.6) : lin(0.55, 0.65, 2.9)
    const base = new THREE.Mesh(
      l.wall
        ? blobRock([0, 0, 0], [0.26, 0.5, 0.4], 30 + l.x, { disp: 0.08, detail: 3, flatR: 0.3 })
        : blobRock([0, 0.12, 0], [0.45, 0.3, 0.4], 30 + l.x, { disp: 0.08, detail: 3, flatTop: 0.36, flatBot: 0.01 }),
      rockFG,
    )
    g.add(base)
    const pivot = new THREE.Group()
    pivot.position.y = l.wall ? 0 : 0.36
    g.add(pivot)
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.62, 10), new THREE.MeshStandardMaterial({ color: lin(0.25, 0.4, 0.45), metalness: 0.6, roughness: 0.35 }))
    stick.position.y = 0.31
    pivot.add(stick)
    const knobMat = new THREE.MeshBasicMaterial({ color: tint.clone().multiplyScalar(0.25) })
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 14), knobMat)
    knob.position.y = 0.66
    pivot.add(knob)
    const hg = pointsGeo(1)
    hg.attributes.position.setXYZ(0, 0, 0.66, 0)
    hg.attributes.aCol.setXYZ(0, tint.r, tint.g, tint.b)
    hg.attributes.aSize.setX(0, 2.2)
    addPoints(pivot, hg, look.pointsMat(0, 0), 6)
    if (l.wall) pivot.rotation.z = Math.PI / 2
    leverViews[l.id] = { pivot, knobMat, tint, halo: hg.attributes.aA }
    root.add(g)
  }

  // ---- atoms: fresnel orbs + halos + deeper lattice planes for solids ----
  const atomMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uWet: { value: 0 }, ...fogU() }, fog: true,
    vertexShader: GL + `varying vec3 vN, vV, vC, vO; varying float vD;
    void main(){ vec4 mv=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);
      vN=normalize(normalMatrix*mat3(instanceMatrix)*normal); vV=-mv.xyz; vC=instanceColor; vO=normal; vD=-mv.z;
      gl_Position=projectionMatrix*mv; }`,
    fragmentShader: GL + `uniform float uTime, uWet; varying vec3 vN, vV, vC, vO; varying float vD;
    void main(){ vec3 N=normalize(vN), V=normalize(vV);
      float ndv=clamp(dot(N,V),0.,1.), fr=pow(1.-ndv,2.2), core=pow(ndv,2.4);
      float sw=vn(vO.xy*2.6+vec2(uTime*.7,vC.r*9.))*.5+.5;
      vec3 col=vC*(.12+.95*core*(.7+.5*sw))+mix(vC,vec3(1.),.3)*fr*1.5;
      vec3 L=normalize(vec3(-.45,.75,.5)), H=normalize(L+V);
      col+=vec3(1.,.95,.8)*pow(max(dot(N,H),0.),60.)*.3;
      gl_FragColor=vec4(mix(col,fogColor,fogF(vD)),1.); }`,
  })
  const atoms = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), atomMat, N)
  atoms.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  atoms.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3).setUsage(THREE.DynamicDrawUsage)
  atoms.frustumCulled = false
  atoms.renderOrder = 4
  root.add(atoms)
  const halosG = pointsGeo(N)
  addPoints(root, halosG, look.pointsMat(0, 0), 5)
  const backG = pointsGeo(N * 2)
  for (let i = 0; i < N * 2; i++) backG.attributes.aSize.setX(i, 0.42)
  addPoints(root, backG, look.pointsMat(2, 0), 1)
  const BR = new Float32Array(N).map(() => RR(0.85, 1.15))

  // frozen cells: a glowing slab behind each ice cell; exposed top edges glow brighter = walkable floor
  const iceU = { uTime: U.uTime, uCol: { value: SC[0] }, ...fogU() }
  const iceGeo = new THREE.PlaneGeometry(A, A)
  const iceEdge = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage)
  iceGeo.setAttribute('aEdge', iceEdge)
  const iceMesh = new THREE.InstancedMesh(
    iceGeo,
    new THREE.ShaderMaterial({
      uniforms: iceU, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: GL + `attribute vec4 aEdge; varying vec2 vUv, vW; varying vec4 vE; varying float vF;
      void main(){ vUv=uv; vE=aEdge; vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.); vW=wp.xy; vec4 mv=viewMatrix*wp; vF=fogF(-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader: GL + `uniform float uTime; uniform vec3 uCol; varying vec2 vUv, vW; varying vec4 vE; varying float vF;
      void main(){ vec2 u=vUv; float top=vE.x*exp(-(1.-u.y)*16.);
        float side=vE.y*exp(-(1.-u.x)*14.)+vE.w*exp(-u.x*14.)+vE.z*exp(-u.y*14.)*.5;
        float facet=pow(1.-abs(sin((vW.x*.35+vW.y*.6)+fbm(vW*.3)*2.)),12.)*.25;
        vec3 c=uCol*(.05+.03*caus(vW*.5,uTime*.4)+facet*.1+side*.22)+mix(uCol,vec3(1.),.45)*top*.55;
        gl_FragColor=vec4(c*(1.-vF),1.); }`,
    }),
    N,
  )
  iceMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  iceMesh.frustumCulled = false
  iceMesh.renderOrder = 2
  iceMesh.count = 0
  root.add(iceMesh)

  // bonds: glowing filaments (solid lattice + liquid pairs)
  const MAXB = N * 4
  const bondMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, ...fogU() }, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: GL + `varying vec3 vN, vV, vC; varying float vY, vF, vI;
    void main(){ vec4 mv=viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.);
      vN=normalize(normalMatrix*mat3(instanceMatrix)*normal); vV=-mv.xyz; vC=instanceColor; vY=uv.y; vF=fogF(-mv.z); vI=float(gl_InstanceID);
      gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime; varying vec3 vN, vV, vC; varying float vY, vF, vI;
    void main(){ float ndv=clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.);
      float pulse=.55+.45*pow(.5+.5*sin(vY*6.283-uTime*2.2+vI*1.7),6.)*1.8;
      float end=smoothstep(0.,.22,vY)*smoothstep(1.,.78,vY);
      gl_FragColor=vec4(vC*pow(ndv,1.3)*pulse*end*(1.-vF),1.); }`,
  })
  const bonds = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), bondMat, MAXB)
  bonds.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  bonds.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXB * 3), 3).setUsage(THREE.DynamicDrawUsage)
  bonds.frustumCulled = false
  bonds.renderOrder = 4
  bonds.count = 0
  root.add(bonds)

  // liquid level: a glowing pool volume whose top follows the highest liquid atom in each column
  const NBIN = 64, binW = W / NBIN
  const pTop = new Float32Array(NBIN), pBot = new Float32Array(NBIN), pAmt = new Float32Array(NBIN)
  const binHi = new Float32Array(NBIN), binLo = new Float32Array(NBIN), binN = new Uint16Array(NBIN)
  const poolU = { uTime: U.uTime, uCol: { value: SC[1] }, ...fogU() }
  const poolGeo = new THREE.BufferGeometry()
  {
    const idx: number[] = []
    for (let b = 0; b < NBIN - 1; b++) {
      const a = b * 2
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
    }
    poolGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NBIN * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage))
    poolGeo.setAttribute('aTop', new THREE.BufferAttribute(new Float32Array(NBIN * 2), 1).setUsage(THREE.DynamicDrawUsage))
    poolGeo.setAttribute('aAmt', new THREE.BufferAttribute(new Float32Array(NBIN * 2), 1).setUsage(THREE.DynamicDrawUsage))
    poolGeo.setIndex(idx)
  }
  const poolMat = new THREE.ShaderMaterial({
    uniforms: poolU, fog: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: GL + `attribute float aTop, aAmt; varying vec2 vW; varying float vTop, vAmt, vF;
    void main(){ vW=position.xy; vTop=aTop; vAmt=aAmt; vec4 mv=modelViewMatrix*vec4(position,1.); vF=fogF(-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: GL + `uniform float uTime; uniform vec3 uCol; varying vec2 vW; varying float vTop, vAmt, vF;
    void main(){ float d=max(0.,vTop-vW.y);
      vec3 c=uCol*(.05+.09*exp(-d*.5));
      c+=uCol*caus(vW*.8,uTime*.9)*.1*exp(-d*.15);
      c+=uCol*exp(-d*3.)*.12;
      c+=mix(uCol,vec3(1.),.3)*exp(-d*d*90.)*1.1;
      gl_FragColor=vec4(c*vAmt*(1.-vF),1.); }`,
  })
  for (const z of [-0.8, 0.72]) {
    const m = add(new THREE.Mesh(poolGeo, poolMat))
    m.position.z = z
    m.frustumCulled = false
    m.renderOrder = 3
  }

  // ---- ribbon trails (gas streaks, electron light trails) and lightning ----
  const gasTr = makeTrails(root, N, small ? 9 : 12)
  const eTr = makeTrails(root, N, small ? 14 : 20)
  const eG = pointsGeo(N)
  addPoints(root, eG, look.pointsMat(2, 0), 7)
  for (let i = 0; i < N; i++) {
    eG.attributes.aCol.setXYZ(i, 1.5, 1.15, 1.9)
    eG.attributes.aSize.setX(i, 0.75)
  }
  // electrode arcs, the arc into the portal, the shock that hits Tardi, stray plasma arcs
  const arcs = [makeBolt(root, 18), makeBolt(root, 18), makeBolt(root, 22)], shockBolt = makeBolt(root, 16), strays = [makeBolt(root, 12), makeBolt(root, 12), makeBolt(root, 12)]
  const strayLife = [0, 0, 0]
  let arcT = 0, strayT = 0
  const va = new THREE.Vector3(), vb = new THREE.Vector3()

  // ---- Tardi ----
  const tardi = createTardi(look)
  root.add(tardi.root)

  // ---- camera: side view with a slow sway ----
  let viewW = W + 1, follow = false, camDist = 40, camX = W / 2, elev = 0.07, rpx = 1, rpy = 1
  let seenRespawns = -1
  let clockT = 0

  const rp = new Float32Array(N * 3), c3 = [0, 0, 0]
  const EDGE = new Float32Array(4)
  let anyIon = false
  const v3 = new THREE.Vector3()

  function resize(w: number, h: number, dpr: number) {
    rpx = w
    rpy = h
    const asp = w / h, tn = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    camera.aspect = asp
    camera.updateProjectionMatrix()
    follow = asp < 1.1
    viewW = follow ? 16 : W + 2
    elev = follow ? 0.05 : 0.07
    camDist = Math.max(viewW / 2 / (tn * asp), (follow ? 30 : 26) / 2 / tn)
    atm.setFogScale(camDist)
    U.uScale.value = (h * dpr) / (2 * tn)
  }

  function update(s: Sim, dt: number, x: number, rdt: number) {
    const { pos, phase, ion, col, epos, ice, tardi: t } = s
    const tm = s.clock * (reduced ? 0.35 : 1)
    clockT = tm
    U.uTime.value = tm
    const clock = s.clock
    const a = Math.min(1, dt * 4), vib = 0.02 + 0.06 * Math.sqrt(Math.min(s.T, TM) / TM)
    const im = atoms.instanceMatrix.array as Float32Array, ic = atoms.instanceColor!.array as Float32Array
    const hp = halosG.attributes, bp = backG.attributes, ep = eG.attributes
    let sx = 0, sy = 0, ions = false
    binN.fill(0)
    binHi.fill(-1)
    binLo.fill(99)
    for (let i = 0; i < N; i++) {
      const ix = i * 2, cx = i * 3, ph = phase[i], io = ion[i]
      let px = pos[ix], py = pos[ix + 1]
      if (ph === 0) {
        px = pos[ix] + Math.sin(clock * 37 + i * 1.7) * vib
        py = pos[ix + 1] + Math.cos(clock * 41 + i * 2.3) * vib
      }
      const pz = s.zOff[i] * (ph === 2 ? 3 : 1)
      rp[cx] = px
      rp[cx + 1] = py
      rp[cx + 2] = pz
      sx += px
      sy += py
      const tc = io ? SC[3] : SC[ph]
      col[cx] += (tc.r - col[cx]) * a
      col[cx + 1] += (tc.g - col[cx + 1]) * a
      col[cx + 2] += (tc.b - col[cx + 2]) * a
      // dimmer gas keeps its red instead of blooming to white
      const rad = io ? 0.18 : ph === 0 ? 0.21 : ph === 1 ? 0.25 : 0.18, o = i * 16, b = BR[i] * (io ? 0.8 : ph === 2 ? 0.6 : ph === 1 ? 0.85 : 1)
      im[o] = rad; im[o + 5] = rad; im[o + 10] = rad; im[o + 12] = px; im[o + 13] = py; im[o + 14] = pz; im[o + 15] = 1
      ic[cx] = col[cx] * b; ic[cx + 1] = col[cx + 1] * b; ic[cx + 2] = col[cx + 2] * b
      hp.position.setXYZ(i, px, py, pz)
      hp.aCol.setXYZ(i, ic[cx], ic[cx + 1], ic[cx + 2])
      hp.aSize.setX(i, io ? 1.3 : ph === 0 ? 0.95 : ph === 1 ? 1.5 : 1.15)
      hp.aA.setX(i, io ? 0.22 : ph === 2 ? 0.3 : 0.1)
      for (let l = 1; l <= 2; l++) {
        const j = i + (l - 1) * N, f = l === 1 ? 0.55 : 0.3
        bp.position.setXYZ(j, px + 0.35 * (l % 2), py + 0.35 * (l % 2), -0.7 * l)
        bp.aCol.setXYZ(j, SC[0].r * f, SC[0].g * f, SC[0].b * f)
        bp.aA.setX(j, ph === 0 ? 1 : 0)
      }
      if (io) {
        ions = true
        ep.position.setXYZ(i, epos[ix], epos[ix + 1], 0.3)
      }
      ep.aA.setX(i, io)
      if (ph === 1) {
        const k = clamp(Math.floor(px / binW), 0, NBIN - 1)
        binN[k]++
        if (py > binHi[k]) binHi[k] = py
        if (py < binLo[k]) binLo[k] = py
      }
    }
    atoms.instanceMatrix.needsUpdate = atoms.instanceColor!.needsUpdate = true
    for (const at of [hp.position, hp.aCol, hp.aSize, hp.aA, bp.position, bp.aCol, bp.aA, ep.position, ep.aA]) at.needsUpdate = true

    // frozen cells
    const iim = iceMesh.instanceMatrix.array as Float32Array
    let nc = 0
    for (let k = 0; k < COLS * ROWS && nc < N; k++) {
      if (!ice[k]) continue
      const c = k % COLS, r = (k / COLS) | 0, o = nc * 16
      iim.fill(0, o, o + 16)
      iim[o] = iim[o + 5] = iim[o + 10] = iim[o + 15] = 1
      iim[o + 12] = (c + 0.5) * A
      iim[o + 13] = (r + 0.5) * A
      iim[o + 14] = -0.42
      EDGE[0] = r + 1 < ROWS && ice[k + COLS] ? 0 : 1
      EDGE[1] = c + 1 < COLS && ice[k + 1] ? 0 : 1
      EDGE[2] = r === 0 || ice[k - COLS] ? 0 : 1
      EDGE[3] = c > 0 && ice[k - 1] ? 0 : 1
      iceEdge.array.set(EDGE, nc * 4)
      nc++
    }
    iceMesh.count = nc
    iceMesh.instanceMatrix.needsUpdate = true
    iceEdge.needsUpdate = true

    // bonds
    const bm = bonds.instanceMatrix.array as Float32Array, bcl = bonds.instanceColor!.array as Float32Array, br = 0.035
    let nb = 0
    const seg = (i: number, j: number, c: THREE.Color, k: number) => {
      if (nb >= MAXB) return
      const p = i * 3, q = j * 3, dx = rp[q] - rp[p], dy = rp[q + 1] - rp[p + 1], l = Math.hypot(dx, dy) || 1e-4
      if (l > 1.2) return
      const o = nb * 16, al = k * sstep(1.35, 0.95, l / A)
      bm[o] = (dy / l) * br; bm[o + 1] = (-dx / l) * br; bm[o + 2] = 0; bm[o + 3] = 0
      bm[o + 4] = dx; bm[o + 5] = dy; bm[o + 6] = rp[q + 2] - rp[p + 2]; bm[o + 7] = 0
      bm[o + 8] = 0; bm[o + 9] = 0; bm[o + 10] = br; bm[o + 11] = 0
      bm[o + 12] = (rp[p] + rp[q]) / 2; bm[o + 13] = (rp[p + 1] + rp[q + 1]) / 2; bm[o + 14] = (rp[p + 2] + rp[q + 2]) / 2; bm[o + 15] = 1
      bcl[nb * 3] = c.r * al; bcl[nb * 3 + 1] = c.g * al; bcl[nb * 3 + 2] = c.b * al
      nb++
    }
    for (let k = 0; k < COLS * ROWS; k++) {
      const i = ice[k] - 1
      if (i < 0) continue
      if ((k % COLS) + 1 < COLS && ice[k + 1]) seg(i, ice[k + 1] - 1, SC[0], 0.8)
      if (k + COLS < COLS * ROWS && ice[k + COLS]) seg(i, ice[k + COLS] - 1, SC[0], 0.8)
    }
    for (let k = 0; k < s.liqBonds.length; k += 2) seg(s.liqBonds[k], s.liqBonds[k + 1], SC[1], 0.35)
    bonds.count = nb
    bonds.instanceMatrix.needsUpdate = bonds.instanceColor!.needsUpdate = true

    // liquid pool volume
    const pa = poolGeo.attributes, pf = Math.min(1, dt * 6)
    for (let k = 0; k < NBIN; k++) {
      const has = binN[k] > 0
      if (has) {
        pTop[k] += (binHi[k] + 0.3 - pTop[k]) * (pAmt[k] < 0.05 ? 1 : pf)
        pBot[k] += (binLo[k] - 0.33 - pBot[k]) * (pAmt[k] < 0.05 ? 1 : pf)
      }
      pAmt[k] += ((has ? Math.min(1, binN[k] / 3) : 0) - pAmt[k]) * pf
    }
    for (let k = 0; k < NBIN; k++) {
      // neighbours share the surface so the pool reads as one body, not columns
      const tp = Math.max(pTop[k], ((pTop[Math.max(0, k - 1)] + pTop[Math.min(NBIN - 1, k + 1)]) / 2) * (pAmt[Math.max(0, k - 1)] > 0.3 && pAmt[Math.min(NBIN - 1, k + 1)] > 0.3 ? 1 : 0))
      const xk = (k + 0.5) * binW, wv = 0.06 * Math.sin(xk * 0.8 - tm * 1.3)
      pa.position.setXYZ(k * 2, xk, Math.max(0, pBot[k]), 0)
      pa.position.setXYZ(k * 2 + 1, xk, tp + wv, 0)
      pa.aTop.setX(k * 2, tp + wv)
      pa.aTop.setX(k * 2 + 1, tp + wv)
      pa.aAmt.setX(k * 2, pAmt[k])
      pa.aAmt.setX(k * 2 + 1, pAmt[k])
    }
    pa.position.needsUpdate = pa.aTop.needsUpdate = pa.aAmt.needsUpdate = true

    // gas streaks + electron light trails
    trailPush(gasTr, (i) => ((c3[0] = rp[i * 3]), (c3[1] = rp[i * 3 + 1]), (c3[2] = rp[i * 3 + 2]), c3), dt, 1 / 40)
    trailBuild(gasTr, 0.14, (i) => {
      if (phase[i] !== 2) return null
      const f = ion[i] ? 0.28 : 1.1
      c3[0] = col[i * 3] * f
      c3[1] = col[i * 3 + 1] * f
      c3[2] = col[i * 3 + 2] * f
      return c3
    })
    if (ions || anyIon) {
      trailPush(eTr, (i) => ((c3[0] = epos[i * 2]), (c3[1] = epos[i * 2 + 1]), (c3[2] = 0.3), c3), dt, 1 / 55)
      trailBuild(eTr, 0.045, (i) => (ion[i] ? ((c3[0] = 1.4), (c3[1] = 0.75), (c3[2] = 1.6), c3) : null))
    }
    anyIon = ions

    // lights, tint, heat glows
    atomLight.position.set(sx / N, sy / N, 3.5)
    atomLight.color.copy(U.uTint.value).multiplyScalar(0.5)
    const burn = s.L.burner.on, cold = s.L.freezer.on || s.L.master.on
    heatU.uCol.value.lerp(burn && !cold ? lin(1.9, 0.6, 0.12) : cold && !burn ? lin(0.25, 0.9, 2.2) : lin(0, 0, 0), a)
    burnLight.intensity += ((burn ? 30 : 0) - burnLight.intensity) * a
    plateU.uHeat.value += ((s.L.plate.on ? 1 : 0) - plateU.uHeat.value) * a
    plateLight.intensity = plateU.uHeat.value * 40
    colU.uA.value += ((updraftOn(s) ? 1 : s.L.plate.on ? 0.25 : 0) - colU.uA.value) * a
    for (const l of s.levers) {
      const v = leverViews[l.id]
      const fl = l.autoOff > 0 ? (Math.sin(l.autoOff * 28) > 0 ? 1 : 0) : 0 // switched off by the other side: blink + wobble
      v.pivot.rotation.z += ((l.wall ? Math.PI / 2 : 0) + (l.on ? -0.6 : 0.6) - v.pivot.rotation.z) * Math.min(1, rdt * 12)
      if (l.autoOff > 0) v.pivot.rotation.z += Math.sin(l.autoOff * 40) * 0.05 * l.autoOff
      v.knobMat.color.copy(v.tint).multiplyScalar(l.on ? 1.5 : fl ? 2.4 : 0.22)
      v.halo.setX(0, l.on ? 0.65 + 0.15 * Math.sin(tm * 4) : fl ? 1 : 0.12)
      v.halo.needsUpdate = true
    }

    // door + arcs
    const pk = Math.min(1, x * 2.2), op = s.doorLift / 2.3
    doorU.uOpen.value = op
    doorU.uGlow.value.setRGB(0.15 + 1.6 * pk, 0.75 - 0.4 * pk, 0.85 + 0.4 * pk)
    doorRimMat.color.setRGB(0.4 + 2 * pk, 2 - 1.2 * pk, 2.2 + 0.3 * pk)
    doorLight.color.copy(doorU.uGlow.value)
    doorLight.intensity = 6 + 18 * op
    orbMat.color.setRGB(2 + 1.2 * pk, 1.1 + 0.6 * pk, 0.45 + 2.8 * pk)
    arcT -= dt
    if (arcT <= 0) {
      arcT = RR(0.04, 0.09)
      regenBolt(arcs[0], orbs[0], orbs[1], 0.35, RR)
      regenBolt(arcs[1], orbs[0], orbs[1], 0.3, RR)
      regenBolt(arcs[2], orbs[1], va.set(DOOR_P.x - 0.85, DOOR_P.y - 0.1, DOOR_P.z + 0.3), 0.4, RR)
    }
    arcs.forEach((Tr, i) => {
      const f = x > 0.01 && (i < 2 || s.doorOpen) ? Math.min(1, 0.3 + x * 1.4) * RR(0.5, 1.4) : 0
      trailBuild(Tr, 0.035, () => (f ? ((c3[0] = 2.2 * f), (c3[1] = 1.6 * f), (c3[2] = 3.4 * f), c3) : null))
    })
    // stray lightning between ions: the plasma is dangerous
    strayT -= dt
    if (x > 0.03 && strayT <= 0) {
      strayT = RR(0.05, 0.35) / Math.min(1, x * 2)
      const si = strayLife.indexOf(Math.min(...strayLife))
      for (let tries = 0; tries < 30; tries++) {
        const i = (rnd() * N) | 0, j = (rnd() * N) | 0
        if (!ion[i] || !ion[j] || i === j) continue
        const d = Math.hypot(pos[i * 2] - pos[j * 2], pos[i * 2 + 1] - pos[j * 2 + 1])
        if (d < 1 || d > 3.5) continue
        regenBolt(strays[si], va.set(pos[i * 2], pos[i * 2 + 1], 0.2), vb.set(pos[j * 2], pos[j * 2 + 1], 0.2), 0.45, RR)
        strayLife[si] = 0.1
        break
      }
    }
    strays.forEach((Tr, si) => {
      strayLife[si] = Math.max(0, strayLife[si] - dt)
      const f = strayLife[si] > 0 ? RR(0.6, 1.3) : 0
      trailBuild(Tr, 0.03, () => (f ? ((c3[0] = 2 * f), (c3[1] = 1.1 * f), (c3[2] = 3 * f), c3) : null))
    })
    // the shock that hits Tardi
    if (s.shockT > 0) regenBolt(shockBolt, va.set(t.x + (Math.random() - 0.5) * 6, Math.min(HT - 0.5, t.y + 3 + Math.random() * 2), 0.4), vb.set(t.x, t.y, 0.4), 0.7, RR)
    trailBuild(shockBolt, 0.08, () => (s.shockT > 0 ? ((c3[0] = 3.2), (c3[1] = 2.6), (c3[2] = 5), c3) : null))

    // Tardi
    tardi.update(t, dt, clock)

    // camera: side view with a slow sway
    if (s.respawns !== seenRespawns) {
      seenRespawns = s.respawns
      camX = Sim.camXFor(START.x, follow, viewW)
    }
    const sway = reduced ? 0 : 1
    const tx = follow ? clamp(t.x, viewW / 2 - 0.5, W - viewW / 2 + 0.5) : W / 2
    camX += (tx - camX) * Math.min(1, dt * 3)
    const ly = HT / 2 - (follow ? 0.5 : -1.0)
    camera.position.set(camX + Math.sin(tm * 0.13) * 0.5 * sway, ly + camDist * elev + Math.sin(tm * 0.17) * 0.3 * sway, camDist + Math.sin(tm * 0.09) * 0.7 * sway)
    camera.lookAt(camX + Math.sin(tm * 0.11) * 0.2 * sway, ly, 0)
    camera.updateMatrixWorld()
    tardi.setView(camera)
    // foreground motes drift past the lens
    fgMotes.update(camera, dt)
  }

  return {
    root,
    fog: atm.fog,
    get time() {
      return clockT
    },
    resize,
    update,
    tint: (mood, dt) => U.uTint.value.lerp(TINT[mood], Math.min(1, dt * 1.5)),
    project(x, y) {
      v3.set(x, y, 0.5).project(camera)
      return [(v3.x * 0.5 + 0.5) * rpx, (-v3.y * 0.5 + 0.5) * rpy]
    },
  }
}
