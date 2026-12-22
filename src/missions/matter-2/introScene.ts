import * as THREE from 'three'
import { GL, addAtmosphere, addBeams, addCloud, addPoints, fogU, pointsGeo, sstep, type Look } from '../../look'
import { color, DUST, GAIN, INTRO, PALETTE } from './palette'
import { dustPoint, sampleOrbital, type Vec3 } from './sim/atom'
import { ease } from './sim/intro'

/** What the intro world asks of the rest of the scene this frame. */
export interface IntroFrame {
  /** a haze over the whole screen: how much (0 to 1) and its colour */
  veil: number
  veilCol: THREE.Color
  fogCol: THREE.Color
  fogDensity: number
  /** a wash over every point sprite, and its colour */
  wash: number
  washCol: THREE.Color
}

export interface IntroWorld {
  root: THREE.Group
  /**
   * One frame of the zoom: `pv` is the zoom position (0 the drop, 1 the molecule, 2 the atom) and `fall` the fall so far
   * (0 to 1; the first 12% of it is Tardi landing in the cloud, still drawn here). Places the camera; Tardi stays at the origin.
   */
  update(pv: number, fall: number, dt: number, camera: THREE.PerspectiveCamera, aspect: number): IntroFrame
  /** the fall's share spent landing in the cloud, before play's own world takes over */
  readonly objects: number
}

/** how far the drop's world grows over the first segment, and how far the water's does over the second (hydrogen atom to atom-sized) */
const ZOOM_A = 60
const ZOOM_B = 4.9
/** the drop: its radius in world units, and how far back the camera sits for a view of 8.3 units tall */
const DROP_R = 2
const CAM_D = 12
/** the share of the fall that is the landing, drawn by this world */
export const LAND = 0.12

/** one bond: the O–H length in world units and the H–O–H angle (104.5 degrees, the real one) */
const BOND = 1.5
const HALF_ANGLE = (104.5 / 2) * (Math.PI / 180)
const H_OFFSET: Vec3 = [Math.sin(HALF_ANGLE) * BOND, -Math.cos(HALF_ANGLE) * BOND, 0]
const O_R = 0.95
const H_R = 0.55

const lerpRGB = (out: THREE.Color, a: number[], b: number[], k: number) => out.setRGB(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)

/**
 * The zoom intro's own world: a glistening drop on a moss strand with Tardi inside, the water in the drop, one water
 * molecule, and a hydrogen atom as a dust cloud. The camera dives; each layer scales about the origin, where Tardi
 * stays, so the drop, the molecule and the atom grow past him one after the other. Built last, after the play scene,
 * so the play scene's random draws are where they always were.
 */
export function createIntroWorld(look: Look, opts: { small: boolean }): IntroWorld {
  const { small } = opts
  const { RR, rnd, u: U } = look
  const Q = small ? 0.45 : 1
  const root = new THREE.Group()
  root.name = 'intro'

  // ---- the backdrop: a gradient that changes with the stop, a glow in the top left corner like sun through the canopy ----
  const sky = { bottom: color(INTRO.drop.bottom), mid: color(INTRO.drop.mid), top: color(INTRO.drop.top), glow: color(INTRO.drop.glow) }
  addAtmosphere(look, root, {
    fogColor: color(INTRO.drop.fog),
    fogDensity: INTRO.drop.fogDensity,
    sky,
    hemisphere: { sky: color([0, 0, 0]), ground: color([0, 0, 0]), intensity: 0 },
    sun: { color: color([0, 0, 0]), intensity: 0, position: [0, 1, 0] },
  })

  // ---- the moss: ribbons that always face the camera, a carpet below, a cradle of leaves around the drop, tall moss behind and at the sides ----
  const dropRoot = new THREE.Group()
  dropRoot.name = 'drop world'
  root.add(dropRoot)
  const bladeMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, ...fogU() },
    fog: true,
    side: THREE.DoubleSide,
    vertexShader:
      GL +
      `uniform float uTime; attribute vec3 iPos, iC; attribute vec4 iA; attribute float iS;
      varying vec3 vC; varying float vT, vD, vS; varying vec2 vP;
      void main(){
        float t=position.y, h=iA.x, w=iA.y, bend=iA.z, az=iA.w;
        vec3 dir=vec3(cos(az),0.,sin(az));
        float sway=sin(uTime*.7+iS*40.+t*2.2)*.05+sin(uTime*1.3+iS*17.)*.025;
        vec3 axis=iPos+vec3(0.,h*t,0.)+dir*(bend*t*t*h+sway*t*h);
        vec3 tang=normalize(vec3(0.,1.,0.)+dir*(2.*bend*t+sway));
        vec4 wp=modelMatrix*vec4(axis,1.);
        vec3 side=normalize(cross(tang,normalize(cameraPosition-wp.xyz)));
        float sc=length(modelMatrix[0].xyz);
        float width=w*(1.-pow(max(t,0.),1.35))*(.55+.45*smoothstep(0.,.25,t));
        wp.xyz+=side*position.x*width*sc;
        vec4 mv=viewMatrix*wp; vD=-mv.z; vT=t; vS=iS; vC=iC; vP=vec2(position.x,t);
        gl_Position=projectionMatrix*mv; }`,
    fragmentShader:
      GL +
      `varying vec3 vC; varying float vT, vD, vS; varying vec2 vP;
      void main(){
        float rib=1.-smoothstep(0.,.16,abs(vP.x));
        vec3 c=vC*(.18+.82*smoothstep(0.,.8,vT));
        c+=vec3(.9,1.15,.32)*pow(max(vT,0.),3.)*.45*(.6+.4*vS);
        c*=1.-rib*.22*(1.-vT);
        c*=.8+.4*vn(vec2(vP.x*3.+vS*50.,vT*6.));
        gl_FragColor=vec4(mix(c,fogColor,fogF(vD)),1.); }`,
  })
  const strip = new THREE.BufferGeometry()
  {
    const SEG = 7, pos: number[] = [], idx: number[] = []
    for (let i = 0; i <= SEG; i++) pos.push(-1, i / SEG, 0, 1, i / SEG, 0)
    for (let i = 0; i < SEG; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    strip.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    strip.setIndex(idx)
  }
  interface Blade {
    pos: Vec3
    h: number
    w: number
    bend: number
    az: number
    c: number[]
  }
  const mossColor = () => {
    const a = INTRO.moss[Math.floor(rnd() * INTRO.moss.length)], k = RR(0.7, 1.25)
    return [a[0] * k, a[1] * k, a[2] * k]
  }
  const addBlades = (list: Blade[], name: string) => {
    const g = new THREE.InstancedBufferGeometry()
    g.index = strip.index
    g.setAttribute('position', strip.getAttribute('position'))
    const n = list.length
    const aPos = new Float32Array(n * 3), aC = new Float32Array(n * 3), aA = new Float32Array(n * 4), aS = new Float32Array(n)
    list.forEach((b, i) => {
      aPos.set(b.pos, i * 3)
      aC.set(b.c, i * 3)
      aA.set([b.h, b.w, b.bend, b.az], i * 4)
      aS[i] = rnd()
    })
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(aPos, 3))
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(aC, 3))
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(aA, 4))
    g.setAttribute('iS', new THREE.InstancedBufferAttribute(aS, 1))
    g.instanceCount = n
    const m = new THREE.Mesh(g, bladeMat)
    m.frustumCulled = false
    m.name = name
    dropRoot.add(m)
    return m
  }
  const TAU = Math.PI * 2
  {
    const carpet: Blade[] = [], tall: Blade[] = []
    // the carpet below the drop, thick in front and thinning to the back
    for (let i = 0, n = Math.round(1300 * Q); i < n; i++) {
      const x = RR(-12, 12), z = RR(-8, 3)
      carpet.push({ pos: [x, -4.3 + 0.5 * Math.sin(x * 0.5) + RR(0, 0.5), z], h: RR(1.3, 3.1), w: RR(0.07, 0.15), bend: RR(-0.5, 0.5), az: RR(0, TAU), c: mossColor() })
    }
    // tall moss behind and at the sides, dim in the fog, to frame the drop
    for (let i = 0, n = Math.round(520 * Q); i < n; i++) {
      const side = rnd() < 0.55
      const x = side ? (rnd() < 0.5 ? -1 : 1) * RR(5.5, 13) : RR(-16, 16), z = side ? RR(-6, 1.5) : RR(-26, -6)
      tall.push({ pos: [x, -4.4, z], h: RR(3, side ? 7 : 11), w: RR(0.1, 0.22), bend: RR(-0.45, 0.45) + (side ? -Math.sign(x) * 0.25 : 0), az: side ? (x < 0 ? 0 : Math.PI) + RR(-0.5, 0.5) : RR(0, TAU), c: mossColor() })
    }
    // a cradle: broad leaves round the foot of the drop, their tips curling out past its sides
    for (let i = 0; i < 22; i++) {
      const th = (i / 22) * TAU + RR(-0.2, 0.2), r = RR(0.5, 1.6)
      carpet.push({ pos: [Math.cos(th) * r, -2.15 + RR(-0.1, 0.1), Math.sin(th) * r * 0.8], h: RR(2.3, 3.6), w: RR(0.26, 0.42), bend: RR(0.55, 0.95), az: th + RR(-0.25, 0.25), c: mossColor() })
    }
    addBlades(carpet, 'moss')
    addBlades(tall, 'tall moss')
  }
  // the strand the drop sits on: a slim stem arching under it, with small leaves along it
  {
    const curve = new THREE.CatmullRomCurve3([[-12, -3.9, 1.4], [-6, -3, 0.8], [-2.4, -2.35, 0.2], [0, -2.12, 0], [2.6, -2.4, -0.3], [6.2, -3.1, -0.8], [12, -4, -1.4]].map((p) => new THREE.Vector3(...p)))
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 60, 0.13, 8, false),
      new THREE.ShaderMaterial({
        uniforms: { ...fogU() },
        fog: true,
        vertexShader: GL + `varying vec3 vN, vV; varying float vD; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
        fragmentShader:
          GL +
          `varying vec3 vN, vV; varying float vD; void main(){ vec3 N=normalize(vN), V=normalize(vV); float ndv=clamp(dot(N,V),0.,1.);
            float lit=clamp(dot(N,normalize(vec3(-.4,.8,.5)))*.5+.5,0.,1.);
            vec3 c=vec3(.05,.17,.03)*(.25+lit)+vec3(.45,.7,.16)*pow(max(1.-ndv,0.),2.5)*.6;
            gl_FragColor=vec4(mix(c,fogColor,fogF(vD)),1.); }`,
      }),
    )
    tube.name = 'strand'
    dropRoot.add(tube)
    const leaves: Blade[] = []
    for (let i = 0, n = 70; i < n; i++) {
      const p = curve.getPoint(RR(0.06, 0.94))
      leaves.push({ pos: [p.x, p.y, p.z], h: RR(0.5, 1.1), w: RR(0.09, 0.18), bend: RR(0.3, 0.9), az: RR(0, TAU), c: mossColor() })
    }
    addBlades(leaves, 'leaves')
  }

  // ---- the drop: glass with a bright rim, two window highlights, and a lens that gathers the light into a crescent low in it ----
  const dropMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 vN, vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime; varying vec3 vN, vV;
      void main(){ vec3 N=normalize(vN), V=normalize(vV);
        float ndv=clamp(dot(N,V),0.,1.), fr=pow(max(1.-ndv,0.),2.6);
        // the image in a drop is upside down: the bright sky low, the dark moss high
        float lens=smoothstep(.55,-.85,N.y);
        float ring=smoothstep(.55,.95,1.-ndv)*(1.-smoothstep(.95,1.,1.-ndv));
        vec3 inside=mix(vec3(.03,.1,.03),vec3(1.1,.9,.42),lens*lens)*.5;
        float crescent=pow(max(lens*(1.-ndv)*1.6-.2,0.),1.6);
        vec3 col=inside+vec3(1.3,1.05,.5)*crescent*.9+vec3(.45,.85,.7)*fr*1.1+vec3(1.,.9,.6)*ring*.35;
        vec3 L1=normalize(vec3(-.55,.7,.55)), H1=normalize(L1+V);
        float s1=pow(max(dot(N,H1),0.),220.)*5.;
        vec3 L2=normalize(vec3(.65,-.35,.5)), H2=normalize(L2+V);
        float s2=pow(max(dot(N,H2),0.),90.)*1.4;
        col+=vec3(1.4,1.35,1.2)*(s1+s2);
        float a=.1+.7*fr+.28*crescent+.18*lens*(1.-ndv)+s1*.7+s2*.5;
        gl_FragColor=vec4(col,clamp(a,0.,.96)); }`,
    uniforms: { uTime: U.uTime },
  })
  const drop = new THREE.Mesh(new THREE.SphereGeometry(DROP_R, 72, 48), dropMat)
  drop.scale.set(1, 0.95, 1)
  drop.renderOrder = 6
  drop.name = 'drop'
  dropRoot.add(drop)
  // the warm light the drop lets through, caught on the moss under it
  const dewG = pointsGeo(3)
  ;([[0.3, -2.6, 0.9, 6.5, 0.5, [1.2, 0.8, 0.3]], [0.4, -2.55, 1.2, 2.2, 0.8, [1.6, 1.2, 0.6]], [-0.5, -1.2, 0.5, 5, 0.1, [0.7, 1, 0.5]]] as const).forEach((d, i) => {
    dewG.attributes.position.setXYZ(i, d[0], d[1], d[2])
    dewG.attributes.aSize.setX(i, d[3])
    dewG.attributes.aA.setX(i, d[4])
    dewG.attributes.aCol.setXYZ(i, d[5][0], d[5][1], d[5][2])
  })
  addPoints(dropRoot, dewG, look.pointsMat(0, 0), 5)

  // ---- the air the drop hangs in: blurred lights far behind, dust in the light, beams from above ----
  addCloud(look, root, {
    n: Math.round(46 * Q + 8), sample: () => [RR(-34, 34), RR(-18, 20), RR(-60, -16)],
    color: [0.7, 0.95, 0.32], size: [2.6, 6.5], alpha: [0.03, 0.1], shape: 1, mode: 2, order: 1,
  })
  addCloud(look, root, {
    n: Math.round(720 * Q), sample: () => [RR(-15, 15), RR(-10, 10), RR(-9, 7)],
    color: [1, 0.85, 0.5], size: [0.03, 0.09], alpha: [0.3, 1], shape: 2, mode: 4, order: 3,
  })
  addBeams(look, root, { n: 7, dir: [0.4, -1, 0.1], color: [0.17, 0.12, 0.03], length: [30, 50], width: [1.6, 4], spread: 9, motes: Math.round(260 * Q), moteColor: [1.2, 0.9, 0.5] })

  // ---- the water: molecules (an oxygen and two hydrogens each) with a soft cloud of electrons round them; the first is the one we dive to ----
  const water = new THREE.Group()
  water.name = 'water'
  root.add(water)
  const MOLS = small ? 38 : 64
  const molMat = new THREE.ShaderMaterial({
    uniforms: { uO: { value: color(INTRO.oxygen) }, uH: { value: color(INTRO.hydrogen) }, uL: { value: new THREE.Vector3(-0.45, 0.75, 0.5).normalize() }, ...fogU() },
    fog: true,
    vertexShader:
      GL +
      `attribute float aK; varying vec3 vN, vV; varying float vK, vD;
      void main(){ mat4 mvm=viewMatrix*modelMatrix*instanceMatrix; vec4 mv=mvm*vec4(position,1.);
        vN=normalize(mat3(mvm)*normal); vV=-mv.xyz; vK=aK; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader:
      GL +
      `uniform vec3 uO, uH, uL; varying vec3 vN, vV; varying float vK, vD;
      void main(){ vec3 N=normalize(vN), V=normalize(vV);
        float ndv=clamp(dot(N,V),0.,1.), wrap=clamp((dot(N,uL)+.5)/1.5,0.,1.);
        vec3 base=mix(uO,uH,vK);
        float fr=pow(max(1.-ndv,0.),2.4), core=pow(max(ndv,0.),1.5);
        vec3 c=base*(.1+.55*wrap)+base*core*.28+mix(base,vec3(.6,.9,1.),.5)*fr*.9;
        vec3 H=normalize(uL+V); c+=vec3(1.)*pow(max(dot(N,H),0.),40.)*.5;
        gl_FragColor=vec4(mix(c,fogColor,fogF(vD)),1.); }`,
  })
  const sph = new THREE.IcosahedronGeometry(1, small ? 2 : 3)
  const molGeo = sph.clone()
  const molK = new THREE.InstancedBufferAttribute(new Float32Array(MOLS * 3), 1)
  for (let m = 0; m < MOLS; m++) molK.array[m * 3 + 1] = molK.array[m * 3 + 2] = 1
  molGeo.setAttribute('aK', molK)
  const atoms = new THREE.InstancedMesh(molGeo, molMat, MOLS * 3)
  atoms.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  atoms.frustumCulled = false
  atoms.name = 'water molecules'
  water.add(atoms)
  interface Mol {
    p: Vec3
    v: Vec3
    spin: Vec3
    rot: Vec3
    /** 0 to 1: when this one appears as the dive goes in */
    late: number
  }
  const mols: Mol[] = []
  /** the molecule we dive to: beside Tardi, bent like the real one */
  const HERO_AT: Vec3 = [2.3, 1.7, 0.2]
  for (let m = 0; m < MOLS; m++) {
    if (m === 0) {
      mols.push({ p: [...HERO_AT], v: [0, 0, 0], spin: [0.02, 0.03, 0.05], rot: [0.05, -0.08, 0.35], late: 0 })
      continue
    }
    let p: Vec3
    do {
      const z = -RR(3, 44), reach = 0.344 * (CAM_D - z)
      p = [RR(-1.5, 1.5) * reach, RR(-1, 1) * reach, z]
    } while (Math.abs(p[0]) < 4.2 && Math.abs(p[1]) < 3.2 && p[2] > -9)
    mols.push({ p, v: [RR(-0.25, 0.25), RR(-0.25, 0.25), RR(-0.1, 0.1)], spin: [RR(-0.7, 0.7), RR(-0.7, 0.7), RR(-0.7, 0.7)], rot: [RR(0, TAU), RR(0, TAU), RR(0, TAU)], late: rnd() })
  }
  const molHalo = pointsGeo(MOLS * 2)
  addPoints(water, molHalo, look.pointsMat(0, 0), 2)

  // ---- the hydrogen atom: one electron's cloud, in the same gold dust as the atom of the forge ----
  const hyd = new THREE.Group()
  hyd.name = 'hydrogen'
  root.add(hyd)
  const dustSize = DUST.size.map((v) => v * (small ? DUST.phoneSize : 1)) as [number, number]
  const dustAlpha = DUST.alpha.map((v) => v * (small ? DUST.phoneAlpha : 1)) as [number, number]
  const c1 = PALETTE.orbital.s1
  const hydDust = addCloud(look, hyd, { n: Math.round(9000 * Q), sample: () => dustPoint('s1', look), color: c1, size: dustSize, alpha: dustAlpha, shape: 3, mode: 3, order: 3 })
  const hydGrains = addCloud(look, hyd, {
    n: Math.round(520 * Q), sample: () => dustPoint('s1', look), color: [c1[0] * 1.6, c1[1] * 1.6, c1[2] * 1.6], minK: 0.6,
    size: [dustSize[1] * 1.4, dustSize[1] * 2.4], alpha: [0.5, 1], shape: 2, mode: 3, order: 3,
  })
  const hydHaze = addCloud(look, hyd, { n: Math.round(150 * (small ? 0.6 : 1)), sample: () => sampleOrbital('s1', look), color: c1, size: [1.2, 2.4], alpha: [0.012, 0.026], shape: 0, mode: 0, order: 2 })
  const hydGlowG = pointsGeo(2)
  ;([[7, 0.2, [1.2, 0.75, 0.25]], [2.6, 0.5, [1.6, 1.1, 0.5]]] as const).forEach((d, i) => {
    hydGlowG.attributes.position.setXYZ(i, 0, 0, 0)
    hydGlowG.attributes.aSize.setX(i, d[0])
    hydGlowG.attributes.aA.setX(i, d[1])
    hydGlowG.attributes.aCol.setXYZ(i, d[2][0], d[2][1], d[2][2])
  })
  addPoints(hyd, hydGlowG, look.pointsMat(0, 0), 2)
  const hydMats = [hydDust, hydGrains, hydHaze].map((p) => p.material as THREE.ShaderMaterial)
  const hydGlowMat = (hyd.children[hyd.children.length - 1] as THREE.Points).material as THREE.ShaderMaterial

  let objects = 0
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) objects++
  })

  // ---- per frame ----
  const frame: IntroFrame = { veil: 0, veilCol: new THREE.Color(), fogCol: new THREE.Color(), fogDensity: 0.01, wash: 0, washCol: new THREE.Color() }
  const M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), E0 = new THREE.Euler(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), H0 = new THREE.Vector3()
  let tm = 0
  const ha = molHalo.attributes

  function update(pv: number, fall: number, dt: number, camera: THREE.PerspectiveCamera, aspect: number): IntroFrame {
    tm += dt
    const D = CAM_D / Math.min(1, aspect)
    const a = Math.min(1, Math.max(0, pv)), b = Math.min(1, Math.max(0, pv - 1))
    const ea = ease(a), eb = ease(b)
    const landing = sstep(0, LAND, fall)

    // the camera looks at Tardi at the origin; landing moves it close in
    camera.position.set(0, 0, D * (1 - 0.8 * landing))
    camera.lookAt(0, 0, 0)

    // which of the three places we are in: the drop in the moss, the water, the hydrogen atom
    const wDrop = 1 - sstep(0.3, 0.5, ea), wAtom = sstep(0.5, 0.92, eb), wWater = Math.max(0, 1 - wDrop - wAtom)
    const s0 = INTRO.drop, s1 = INTRO.water, s2 = INTRO.atom
    const mix3 = (key: 'bottom' | 'mid' | 'top' | 'glow' | 'fog', out: THREE.Color) => {
      out.setRGB(
        s0[key][0] * wDrop + s1[key][0] * wWater + s2[key][0] * wAtom,
        s0[key][1] * wDrop + s1[key][1] * wWater + s2[key][1] * wAtom,
        s0[key][2] * wDrop + s1[key][2] * wWater + s2[key][2] * wAtom,
      )
    }
    mix3('bottom', sky.bottom)
    mix3('mid', sky.mid)
    mix3('top', sky.top)
    mix3('glow', sky.glow)
    mix3('fog', frame.fogCol)
    frame.fogDensity = s0.fogDensity * wDrop + s1.fogDensity * wWater + s2.fogDensity * wAtom

    // the drop's world grows past Tardi, and is gone once the camera is well inside the drop
    const sA = Math.exp(Math.log(ZOOM_A) * ea)
    dropRoot.visible = sA < 16
    dropRoot.scale.setScalar(sA)

    // the water grows to its real size; in the second segment it grows again about the hydrogen of the first molecule
    const mW = Math.exp(Math.log(ZOOM_A) * (ea - 1)) * Math.exp(Math.log(ZOOM_B) * eb)
    water.visible = ea > 0.3 && eb < 0.97
    for (let m = 0; m < MOLS; m++) {
      const mol = mols[m]
      if (m > 0) {
        mol.p[0] += mol.v[0] * dt
        mol.p[1] += mol.v[1] * dt
        mol.p[2] += mol.v[2] * dt
      }
      E0.set(mol.rot[0] + mol.spin[0] * tm, mol.rot[1] + mol.spin[1] * tm, mol.rot[2] + mol.spin[2] * tm)
      Q0.setFromEuler(E0)
      const appear = sstep(0.3 + 0.2 * mol.late, 0.56 + 0.2 * mol.late, ea) * (m === 0 ? 1 : 1 - sstep(0.4, 0.8, eb))
      const k = m === 0 ? 1 : appear
      const at = (i: number, off: Vec3, r: number) => {
        V3.set(off[0], off[1], off[2]).applyQuaternion(Q0)
        atoms.setMatrixAt(m * 3 + i, M4.compose(V3.set(mol.p[0] + V3.x, mol.p[1] + V3.y, mol.p[2] + V3.z), Q0, S3.set(r * k, r * k, r * k)))
      }
      at(0, [0, 0, 0], O_R)
      at(1, H_OFFSET, H_R)
      at(2, [-H_OFFSET[0], H_OFFSET[1], 0], H_R)
      if (m === 0) H0.set(H_OFFSET[0], H_OFFSET[1], H_OFFSET[2]).applyQuaternion(Q0).add(V3.set(mol.p[0], mol.p[1], mol.p[2]))
      // its cloud: two soft sprites per molecule, sized with the molecule
      for (let j = 0; j < 2; j++) {
        const i = m * 2 + j, big = m === 0 ? 1.7 : 1
        ha.position.setXYZ(i, mol.p[0], mol.p[1], mol.p[2])
        ha.aCol.setXYZ(i, INTRO.molHalo[0], INTRO.molHalo[1], INTRO.molHalo[2])
        ha.aSize.setX(i, (j ? 2.6 : 5) * mW * big * k)
        ha.aA.setX(i, (j ? 0.12 : 0.1) * k * (m === 0 ? 1.8 : 1) * (1 - sstep(0.6, 0.95, eb)))
      }
    }
    atoms.instanceMatrix.needsUpdate = true
    ha.position.needsUpdate = ha.aCol.needsUpdate = ha.aSize.needsUpdate = ha.aA.needsUpdate = true
    // the anchor: the zoom's centre slides from Tardi onto the first molecule's hydrogen
    water.scale.setScalar(mW)
    water.position.set(-H0.x * eb * mW, -H0.y * eb * mW, -H0.z * eb * mW)
    // (the halo sprites sit in water space and ride the same transform; only their sizes were scaled, above)

    // the hydrogen atom's cloud fades in as the molecule's hydrogen grows into it
    const hFade = sstep(0.5, 0.96, eb)
    hyd.visible = hFade > 0.01
    hydMats.forEach((m, i) => (m.uniforms.uGain.value = hFade * (i === 2 ? 1.2 : GAIN.boost.s1 * 0.95)))
    hydGlowMat.uniforms.uGain.value = hFade
    hyd.rotation.y = tm * 0.05

    // the water tints every point sprite (motes, lights) a watery blue while Tardi is in it
    frame.wash = sstep(0.38, 0.55, ea) * 0.7 * (1 - sstep(0.4, 0.85, eb))
    frame.washCol.setRGB(INTRO.waterWash[0], INTRO.waterWash[1], INTRO.waterWash[2])

    // the haze: a flash as the camera goes through the drop's skin, one as the hydrogen becomes the atom, and the amber of landing
    const wall = Math.log(D / DROP_R) / Math.log(ZOOM_A)
    const flashA = Math.exp(-(((ea - wall) / 0.05) ** 2)) * 0.8
    const flashB = Math.exp(-(((eb - 0.72) / 0.13) ** 2)) * 0.6
    frame.veil = Math.max(flashA, flashB, landing * 0.97)
    if (landing > 0.001) lerpRGB(frame.veilCol, [0.5, 0.3, 0.1], [0.7, 0.42, 0.14], landing)
    else if (flashA >= flashB) frame.veilCol.setRGB(0.55, 0.9, 1)
    else frame.veilCol.setRGB(0.95, 0.72, 0.4)
    return frame
  }

  return { root, update, objects }
}
