import * as THREE from 'three'
import { GL, addAtmosphere, addBeams, addCloud, addPoints, fogU, pointsGeo, sstep, type Look } from '../../look'
import { color, DUST, GAIN, INTRO, PALETTE } from './palette'
import { dustPoint, sampleOrbital, type Vec3 } from './sim/atom'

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
  /** the post chain's ripple: strength, ring radius, ring width, lens swell (all 0 when there is none) */
  ripple: [number, number, number, number]
  /** how much wider the lens goes, as a share of the field of view (the burst into the cloud) */
  punch: number
}

export interface IntroWorld {
  root: THREE.Group
  /**
   * One frame of the dive: `pv` is the dive position (0 the drop, 1 the molecule, 2 the atom) and `fall` the fall so far
   * (0 to 1; the first `LAND` of it is the burst into the cloud, still drawn here). Places the camera; Tardi stays at the origin.
   */
  update(pv: number, fall: number, dt: number, camera: THREE.PerspectiveCamera, aspect: number): IntroFrame
  /** the fall's share spent landing in the cloud, before play's own world takes over */
  readonly objects: number
}

/** the drop is passed through at this share of the first half of the dive (the camera meets its skin): the keyframes in `sim/intro` hit it at 4.6 s */
const WALL = 0.4376
/** how far the water's world grows over the second half (a hydrogen atom to atom-sized) */
const ZOOM_B = 4.9
/** the drop: its radius in world units, and how far back the camera sits for a view of 8.3 units tall */
const DROP_R = 2
const CAM_D = 12
/** the share of the fall that is the burst into the cloud, drawn by this world */
export const LAND = 0.16
/** how far in (as a share of the camera's distance) the burst carries the camera, and how it eases: fast at first, then settling */
const BURST_IN = 0.82
/** the burst's camera and view: 0 at the start of the fall, 1 when play's world takes over */
export const surge = (landing: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, landing)), 3)

/** one bond: the O–H length in world units and the H–O–H angle (104.5 degrees, the real one) */
const BOND = 1.5
const HALF_ANGLE = (104.5 / 2) * (Math.PI / 180)
const O_R = 0.95
const H_R = 0.55
const TAU = Math.PI * 2

const lerpRGB = (out: THREE.Color, a: number[], b: number[], k: number) => out.setRGB(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

/**
 * The dive's own world: a glistening drop on a moss strand with Tardi inside, the water in the drop (molecules that tumble and
 * jiggle, fast), one water molecule, and a hydrogen atom as a dust cloud with a burst of rushing streaks to carry the camera into it.
 * The camera dives; each layer scales about the origin, where Tardi stays, so the drop, the molecules and the atom grow past him in
 * one continuous move. Built last, after the play scene, so the play scene's random draws are where they always were.
 */
export function createIntroWorld(look: Look, opts: { small: boolean }): IntroWorld {
  const { small } = opts
  const { RR, rnd, u: U } = look
  const Q = small ? 0.5 : 1
  const root = new THREE.Group()
  root.name = 'intro'

  // ---- the backdrop: a gradient that changes with the place, a glow in the top left corner like sun through the canopy ----
  const sky = { bottom: color(INTRO.drop.bottom), mid: color(INTRO.drop.mid), top: color(INTRO.drop.top), glow: color(INTRO.drop.glow) }
  addAtmosphere(look, root, {
    fogColor: color(INTRO.drop.fog),
    fogDensity: INTRO.drop.fogDensity,
    sky,
    hemisphere: { sky: color([0, 0, 0]), ground: color([0, 0, 0]), intensity: 0 },
    sun: { color: color([0, 0, 0]), intensity: 0, position: [0, 1, 0] },
  })

  // ---- the moss: leafy shoots (a thin stem with small leaves spiralling up it, dense at the tip), in cushions below the drop,
  // tall hair-cap shoots behind and at the sides, and a cradle of broad leaves round the foot of the drop ----
  const dropRoot = new THREE.Group()
  dropRoot.name = 'drop world'
  root.add(dropRoot)
  const LEAVES = 18
  const mossMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uL: { value: new THREE.Vector3(-0.4, 0.8, 0.5).normalize() }, ...fogU() },
    fog: true,
    side: THREE.DoubleSide,
    vertexShader:
      GL +
      `uniform float uTime; uniform vec3 uL;
      attribute vec3 iPos, iC; attribute vec4 iA; attribute vec2 iB; attribute vec4 aG;
      varying vec3 vC; varying float vT, vD, vK, vL, vS; varying vec2 vP;
      void main(){
        float h=iA.x, L=iA.y, bend=iA.z, az=iA.w, wr=iB.x, seed=iB.y, t=aG.x;
        vec3 dirh=vec3(cos(az),0.,sin(az));
        float sway=sin(uTime*.7+seed*40.+t*2.2)*.05+sin(uTime*1.3+seed*17.)*.025;
        vec3 axis=iPos+vec3(0.,h*t,0.)+dirh*(bend*t*t*h+sway*t*h);
        vec3 tang=normalize(vec3(0.,1.,0.)+dirh*(2.*bend*t+sway));
        vec3 wp; float lit=.5;
        if(aG.y<.5){
          // the stem: a thin ribbon that faces the camera
          vec4 w0=modelMatrix*vec4(axis,1.);
          vec3 side=normalize(cross(tang,normalize(cameraPosition-w0.xyz)));
          float sc=length(modelMatrix[0].xyz);
          wp=w0.xyz+side*position.x*(.02+.022*L)*(1.-.5*t)*sc;
          vP=vec2(0.,t);
        } else {
          // a leaf: it leaves the stem on the golden angle, splayed low on the stem and closer to it near the tip
          vec3 up0=abs(tang.y)<.92?vec3(0.,1.,0.):vec3(1.,0.,0.);
          vec3 b1=normalize(cross(tang,up0)), b2=cross(tang,b1);
          float phi=aG.z+seed*6.283+sway*2.;
          vec3 radial=b1*cos(phi)+b2*sin(phi);
          float spread=mix(1.05,.45,t);
          vec3 ld=normalize(tang*cos(spread)+radial*sin(spread)+vec3(0.,-.2,0.)*(1.-t));
          vec3 ls=normalize(cross(ld,tang));
          float len=L*aG.w;
          vec3 p=axis+ld*(position.y*len)+ls*(position.x*len*.36*wr)+tang*position.y*len*.12;
          wp=(modelMatrix*vec4(p,1.)).xyz;
          vec3 n=normalize(mat3(modelMatrix)*cross(ld,ls));
          lit=abs(dot(n,uL));
          vP=position.xy;
        }
        vec4 mv=viewMatrix*vec4(wp,1.);
        vD=-mv.z; vT=t; vS=seed; vC=iC; vK=aG.y; vL=lit;
        gl_Position=projectionMatrix*mv; }`,
    fragmentShader:
      GL +
      `varying vec3 vC; varying float vT, vD, vK, vL, vS; varying vec2 vP;
      void main(){
        vec3 c;
        if(vK>.5){
          float hw=sin(3.14159*pow(max(clamp(vP.y,0.,1.),0.),.7));
          if(abs(vP.x)>hw) discard;
          float vein=1.-smoothstep(0.,.13,abs(vP.x));
          float tip=smoothstep(.15,1.,vP.y);
          c=vC*(.08+.55*vL);
          // the light through a leaf: yellow-green, strongest where the leaf is thin
          c+=vec3(.5,.8,.18)*pow(max(1.-vL,0.),2.)*.16*(.45+.55*tip);
          c+=vec3(.7,.9,.22)*tip*.06*vT;
          c*=1.-vein*.22;
          c*=.85+.3*vn(vP*5.+vS*40.);
        } else c=vC*vec3(.5,.42,.22)*(.35+.65*vT);
        gl_FragColor=vec4(mix(c,fogColor,fogF(vD)),1.); }`,
  })
  // one shoot: a stem of 8 segments, and 18 leaves, each a quad whose outline the fragment shader cuts (u across, v along)
  const shoot = new THREE.BufferGeometry()
  {
    const SEG = 8, pos: number[] = [], g: number[] = [], idx: number[] = []
    for (let i = 0; i <= SEG; i++) {
      pos.push(-1, 0, 0, 1, 0, 0)
      g.push(i / SEG, 0, 0, 0, i / SEG, 0, 0, 0)
    }
    for (let i = 0; i < SEG; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    for (let k = 0; k < LEAVES; k++) {
      const t = 0.1 + (0.9 * k) / (LEAVES - 1), phi = k * 2.39996
      // longer at the tip: the moss shoot's tuft
      const size = 0.55 + 0.75 * sstep(0.5, 1, t)
      const base = pos.length / 3
      for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
        pos.push(u, v, 0)
        g.push(t, 1, phi, size)
      }
      idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
    }
    shoot.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    shoot.setAttribute('aG', new THREE.Float32BufferAttribute(g, 4))
    shoot.setIndex(idx)
  }
  interface Shoot {
    pos: Vec3
    h: number
    /** the leaf length */
    L: number
    /** the leaf width share (1 broad, 0.5 narrow and spiky) */
    wr: number
    bend: number
    az: number
    c: number[]
  }
  const mossColor = () => {
    const a = INTRO.moss[Math.floor(rnd() * INTRO.moss.length)], k = RR(0.7, 1.3)
    return [a[0] * k, a[1] * k, a[2] * k]
  }
  const addShoots = (list: Shoot[], name: string) => {
    const g = new THREE.InstancedBufferGeometry()
    g.index = shoot.index
    g.setAttribute('position', shoot.getAttribute('position'))
    g.setAttribute('aG', shoot.getAttribute('aG'))
    const n = list.length
    const aPos = new Float32Array(n * 3), aC = new Float32Array(n * 3), aA = new Float32Array(n * 4), aB = new Float32Array(n * 2)
    list.forEach((b, i) => {
      aPos.set(b.pos, i * 3)
      aC.set(b.c, i * 3)
      aA.set([b.h, b.L, b.bend, b.az], i * 4)
      aB.set([b.wr, rnd()], i * 2)
    })
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(aPos, 3))
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(aC, 3))
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(aA, 4))
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(aB, 2))
    g.instanceCount = n
    const m = new THREE.Mesh(g, mossMat)
    m.frustumCulled = false
    m.name = name
    dropRoot.add(m)
    return m
  }
  {
    const cushion: Shoot[] = [], tall: Shoot[] = []
    // cushions below the drop: clumps of short shoots, thick in front and thinning to the back
    for (let c = 0, nc = Math.round(190 * Q); c < nc; c++) {
      const cx = RR(-12, 12), cz = RR(-8, 3), cy = -4.3 + 0.5 * Math.sin(cx * 0.5)
      const base = mossColor()
      for (let i = 0, n = Math.round(RR(10, 15)); i < n; i++) {
        const th = RR(0, TAU), r = RR(0, 0.5)
        const k = RR(0.85, 1.15)
        cushion.push({ pos: [cx + Math.cos(th) * r, cy + RR(0, 0.35), cz + Math.sin(th) * r], h: RR(0.7, 1.6), L: RR(0.14, 0.24), wr: RR(0.9, 1.2), bend: RR(-0.5, 0.5), az: RR(0, TAU), c: [base[0] * k, base[1] * k, base[2] * k] })
      }
    }
    // tall hair-cap shoots behind and at the sides, dim in the fog, to frame the drop
    for (let i = 0, n = Math.round(360 * Q); i < n; i++) {
      const side = rnd() < 0.55
      const x = side ? (rnd() < 0.5 ? -1 : 1) * RR(5.5, 13) : RR(-16, 16), z = side ? RR(-6, 1.5) : RR(-26, -6)
      tall.push({ pos: [x, -4.4, z], h: RR(3, side ? 7 : 11), L: RR(0.4, 0.62), wr: RR(0.5, 0.75), bend: RR(-0.45, 0.45) + (side ? -Math.sign(x) * 0.25 : 0), az: side ? (x < 0 ? 0 : Math.PI) + RR(-0.5, 0.5) : RR(0, TAU), c: mossColor() })
    }
    // a cradle: broad-leaved shoots round the foot of the drop, their tips curling out past its sides
    for (let i = 0; i < 24; i++) {
      const th = (i / 24) * TAU + RR(-0.2, 0.2), r = RR(0.5, 1.6)
      cushion.push({ pos: [Math.cos(th) * r, -2.15 + RR(-0.1, 0.1), Math.sin(th) * r * 0.8], h: RR(1.5, 2.5), L: RR(0.28, 0.4), wr: RR(1.1, 1.4), bend: RR(0.55, 0.95), az: th + RR(-0.25, 0.25), c: mossColor() })
    }
    addShoots(cushion, 'moss')
    addShoots(tall, 'tall moss')
  }
  // the strand the drop sits on: a slim stem arching under it, with small leafy sprigs along it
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
    const sprigs: Shoot[] = []
    for (let i = 0, n = 60; i < n; i++) {
      const p = curve.getPoint(RR(0.06, 0.94))
      sprigs.push({ pos: [p.x, p.y, p.z], h: RR(0.5, 1.0), L: RR(0.12, 0.2), wr: RR(0.9, 1.2), bend: RR(0.3, 0.9), az: RR(0, TAU), c: mossColor() })
    }
    addShoots(sprigs, 'sprigs')
  }

  // ---- the drop: glass with a bright rim, two window highlights, a lens that gathers the light into a crescent low in it, and a
  // skin that ripples (more as the camera comes to it) ----
  const dropMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 vN, vV, vO; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vO=position; vN=normalize(normalMatrix*normal); vV=-mv.xyz; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform float uTime, uRip; varying vec3 vN, vV, vO;
      void main(){ vec3 N=normalize(vN), V=normalize(vV);
        // the skin of a drop is never still: waves cross it, and they grow as the camera meets it
        vec3 ph=vO*vec3(3.1,2.6,3.4)+vec3(uTime*1.7,uTime*-2.3,uTime*1.3);
        N=normalize(N+uRip*.07*vec3(cos(ph.x)+cos(ph.y*1.7), cos(ph.y)+cos(ph.z*1.3), cos(ph.z)+cos(ph.x*2.1)));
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
    uniforms: { uTime: U.uTime, uRip: { value: 0.4 } },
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

  // ---- the water: molecules (an oxygen and two hydrogens each) that tumble and shake, with a soft cloud of electrons round them;
  // the first is the one we dive to. Some are in front of the camera's path and stream past it as the dive goes in. ----
  const water = new THREE.Group()
  water.name = 'water'
  root.add(water)
  const MOLS = small ? 44 : 72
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
    /** how fast it tumbles about each axis (rad/s), and where it starts */
    spin: Vec3
    rot: Vec3
    /** 0 to 1: when this one appears as the dive goes in */
    late: number
    /** its own phase for the shaking, and how hard it shakes */
    ph: number
    shake: number
  }
  const mols: Mol[] = []
  /** the molecule we dive to: beside Tardi, bent like the real one */
  const HERO_AT: Vec3 = [2.3, 1.7, 0.2]
  for (let m = 0; m < MOLS; m++) {
    if (m === 0) {
      mols.push({ p: [...HERO_AT], v: [0, 0, 0], spin: [0.03, 0.05, 0.08], rot: [0.05, -0.08, 0.35], late: 0, ph: 1.3, shake: 0.4 })
      continue
    }
    let p: Vec3
    do {
      // in front of the camera's path as well as behind Tardi: the near ones stream out past the edges of the screen and the camera
      const z = RR(-44, 8), reach = 0.344 * (CAM_D - z)
      p = [RR(-1.5, 1.5) * reach, RR(-1, 1) * reach, z]
    } while (Math.abs(p[0]) < 4.4 && Math.abs(p[1]) < 3.4 && p[2] > -9)
    // water is heat: they spin fast, in every direction, and never stop shaking
    const sp = () => (rnd() < 0.5 ? -1 : 1) * RR(1.1, 3.4)
    mols.push({ p, v: [RR(-0.5, 0.5), RR(-0.5, 0.5), RR(-0.25, 0.25)], spin: [sp(), sp(), sp()], rot: [RR(0, TAU), RR(0, TAU), RR(0, TAU)], late: rnd(), ph: RR(0, TAU), shake: 1 })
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

  // ---- the burst: streaks of light that rush out of the middle past the camera as it plunges into the cloud ----
  const STREAKS = small ? 110 : 190
  const streakMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { uAmt: { value: 0 }, uFlow: { value: 0 }, uCamZ: { value: CAM_D }, uAspect: { value: 1 }, uCol: { value: new THREE.Color(2.4, 1.6, 0.8) } },
    vertexShader: `uniform float uFlow, uCamZ, uAspect; attribute vec4 iS; varying float vAlong, vSide, vFade;
      void main(){
        float f=fract(iS.z+uFlow*iS.w);
        float zh=mix(-26.,uCamZ-.8,f), zt=zh-(2.5+7.*iS.w);
        vec3 h=vec3(cos(iS.x),sin(iS.x),0.)*iS.y; h.z=zh; vec3 t=h; t.z=zt;
        vec4 ch=projectionMatrix*viewMatrix*vec4(h,1.), ct=projectionMatrix*viewMatrix*vec4(t,1.);
        vec2 nh=ch.xy/ch.w, nt=ct.xy/ct.w;
        vec2 dir=normalize((nh-nt)*vec2(uAspect,1.)+vec2(1e-6));
        vec2 perp=vec2(-dir.y/uAspect,dir.x);
        vec4 p=mix(ct,ch,position.x);
        p.xy+=perp*position.y*.006*p.w*(.6+.8*iS.w);
        vAlong=position.x; vSide=position.y; vFade=sin(3.14159*f);
        gl_Position=p; }`,
    fragmentShader: `uniform float uAmt; uniform vec3 uCol; varying float vAlong, vSide, vFade;
      void main(){ float a=uAmt*vFade*pow(max(vAlong,0.),1.6)*(1.-vSide*vSide);
        gl_FragColor=vec4(uCol,a); }`,
  })
  const streakGeo = new THREE.InstancedBufferGeometry()
  streakGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 0, 1, 0, 1, -1, 0, 1, 1, 0], 3))
  streakGeo.setIndex([0, 1, 2, 2, 1, 3])
  {
    const iS = new Float32Array(STREAKS * 4)
    for (let i = 0; i < STREAKS; i++) iS.set([RR(0, TAU), RR(0.7, 7.5), rnd(), RR(0.7, 1.3)], i * 4)
    streakGeo.setAttribute('iS', new THREE.InstancedBufferAttribute(iS, 4))
    streakGeo.instanceCount = STREAKS
  }
  const streaks = new THREE.Mesh(streakGeo, streakMat)
  streaks.frustumCulled = false
  streaks.renderOrder = 8
  streaks.name = 'burst streaks'
  streaks.visible = false
  root.add(streaks)

  let objects = 0
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) objects++
  })

  // ---- per frame ----
  const frame: IntroFrame = { veil: 0, veilCol: new THREE.Color(), fogCol: new THREE.Color(), fogDensity: 0.01, wash: 0, washCol: new THREE.Color(), ripple: [0, 0, 0.1, 0], punch: 0 }
  const M4 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), E0 = new THREE.Euler(), V3 = new THREE.Vector3(), S3 = new THREE.Vector3(), H0 = new THREE.Vector3()
  let tm = 0
  const ha = molHalo.attributes

  function update(pv: number, fall: number, dt: number, camera: THREE.PerspectiveCamera, aspect: number): IntroFrame {
    tm += dt
    const D = CAM_D / Math.min(1, aspect)
    // the first half of the dive is a growth of the drop's world by `za`, which carries the camera to the drop's skin at exactly WALL
    const za = Math.exp(Math.log(D / DROP_R) / WALL)
    // the dive is one move: the position runs straight through, with no easing of its own (the keyframes in `sim/intro` carry the pace)
    const ea = clamp01(pv), eb = clamp01(pv - 1)
    const L = clamp01(fall / LAND), rush = surge(L)

    // the camera looks at Tardi at the origin; the burst plunges it into the cloud
    camera.position.set(0, 0, D * (1 - BURST_IN * rush))
    camera.lookAt(0, 0, 0)

    // which of the three places we are in: the drop in the moss, the water, the hydrogen atom
    const wDrop = 1 - sstep(WALL - 0.05, WALL + 0.03, ea), wAtom = sstep(0.5, 0.92, eb), wWater = Math.max(0, 1 - wDrop - wAtom)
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
    const sA = Math.exp(Math.log(za) * ea)
    dropRoot.visible = sA < D * 1.3
    dropRoot.scale.setScalar(sA)
    // the skin's waves grow as the camera comes to it
    dropMat.uniforms.uRip.value = 0.4 + 1.8 * sstep(WALL - 0.3, WALL - 0.01, ea)

    // the water grows to its real size; in the second half it grows again about the hydrogen of the first molecule
    const mW = Math.exp(Math.log(za) * (ea - 1)) * Math.exp(Math.log(ZOOM_B) * eb)
    water.visible = ea > 0.3 && eb < 0.97
    const bondAt = (m: Mol, k: number): Vec3 => {
      // the bond stretches and the angle bends, the way the real one does (many times in a second)
      const wob = m.shake * (0.9 + 0.12 * (k ? 1 : -1))
      const a = HALF_ANGLE + 0.1 * wob * Math.sin(tm * 8.7 + m.ph + k * 2.1), len = BOND * (1 + 0.09 * wob * Math.sin(tm * 12.3 + m.ph * 1.7 + k * 1.3))
      return [Math.sin(a) * len * (k ? 1 : -1), -Math.cos(a) * len, 0]
    }
    for (let m = 0; m < MOLS; m++) {
      const mol = mols[m]
      if (m > 0) {
        mol.p[0] += mol.v[0] * dt
        mol.p[1] += mol.v[1] * dt
        mol.p[2] += mol.v[2] * dt
      }
      E0.set(mol.rot[0] + mol.spin[0] * tm, mol.rot[1] + mol.spin[1] * tm, mol.rot[2] + mol.spin[2] * tm)
      Q0.setFromEuler(E0)
      // the shake: a quick tremble about where it is
      const sh = mol.shake * 0.09, ph = mol.ph
      const jx = Math.sin(tm * 19 + ph) * sh, jy = Math.sin(tm * 23 + ph * 1.9) * sh, jz = Math.sin(tm * 17 + ph * 0.7) * sh
      const appear = sstep(WALL + 0.02 + 0.2 * mol.late, WALL + 0.2 + 0.2 * mol.late, ea) * (m === 0 ? 1 : 1 - sstep(0.4, 0.8, eb))
      const k = m === 0 ? 1 : appear
      const at = (i: number, off: Vec3, r: number) => {
        V3.set(off[0], off[1], off[2]).applyQuaternion(Q0)
        atoms.setMatrixAt(m * 3 + i, M4.compose(V3.set(mol.p[0] + jx + V3.x, mol.p[1] + jy + V3.y, mol.p[2] + jz + V3.z), Q0, S3.set(r * k, r * k, r * k)))
      }
      const hA = bondAt(mol, 1), hB = bondAt(mol, 0)
      at(0, [0, 0, 0], O_R)
      at(1, hA, H_R)
      at(2, hB, H_R)
      if (m === 0) H0.set(hA[0], hA[1], hA[2]).applyQuaternion(Q0).add(V3.set(mol.p[0] + jx, mol.p[1] + jy, mol.p[2] + jz))
      // its cloud: two soft sprites per molecule, sized with the molecule
      for (let j = 0; j < 2; j++) {
        const i = m * 2 + j, big = m === 0 ? 1.7 : 1
        ha.position.setXYZ(i, mol.p[0] + jx, mol.p[1] + jy, mol.p[2] + jz)
        ha.aCol.setXYZ(i, INTRO.molHalo[0], INTRO.molHalo[1], INTRO.molHalo[2])
        ha.aSize.setX(i, (j ? 2.6 : 5) * mW * big * k)
        ha.aA.setX(i, (j ? 0.12 : 0.1) * k * (m === 0 ? 1.8 : 1) * (1 - sstep(0.6, 0.95, eb)))
      }
    }
    atoms.instanceMatrix.needsUpdate = true
    ha.position.needsUpdate = ha.aCol.needsUpdate = ha.aSize.needsUpdate = ha.aA.needsUpdate = true
    // the anchor: the dive's centre slides from Tardi onto the first molecule's hydrogen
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
    frame.wash = sstep(WALL - 0.02, WALL + 0.12, ea) * 0.7 * (1 - sstep(0.4, 0.85, eb))
    frame.washCol.setRGB(INTRO.waterWash[0], INTRO.waterWash[1], INTRO.waterWash[2])

    // the skin: a ripple runs out from the middle of the screen as the camera goes through, and the picture swells like a lens
    const r = (ea - (WALL - 0.04)) / 0.2
    const rip = r > 0 && r < 1 ? Math.sin(Math.PI * Math.pow(r, 0.7)) : 0
    frame.ripple[0] = rip
    frame.ripple[1] = 0.03 + 0.85 * clamp01(r)
    frame.ripple[2] = 0.07 + 0.1 * clamp01(r)
    frame.ripple[3] = rip

    // the burst: the field of view punches wide as the camera plunges in, and streaks rush past it
    frame.punch = 0.36 * Math.exp(-(((L - 0.22) / 0.2) ** 2)) * (fall > 0 ? 1 : 0)
    const rushing = fall > 0 && L < 1
    streaks.visible = rushing
    if (rushing) {
      streakMat.uniforms.uAmt.value = 0.95 * Math.pow(Math.sin(Math.PI * Math.min(1, L * 1.05)), 0.8)
      streakMat.uniforms.uFlow.value = L * 1.6
      streakMat.uniforms.uCamZ.value = camera.position.z
      streakMat.uniforms.uAspect.value = aspect
    }

    // the haze: a flash as the camera goes through the drop's skin, one as the hydrogen becomes the atom, a white-gold flash at the
    // burst, and a short veil at the end of it that covers the change over to the forge's own world
    const flashA = Math.exp(-(((ea - WALL) / 0.035) ** 2)) * 0.75
    const flashB = Math.exp(-(((eb - 0.72) / 0.13) ** 2)) * 0.6
    const flashC = Math.exp(-(((L - 0.04) / 0.05) ** 2)) * 0.85 * (fall > 0 ? 1 : 0)
    const cover = sstep(0.8, 1, L) * (fall > 0 ? 0.8 : 0)
    frame.veil = Math.max(flashA, flashB, flashC, cover)
    if (cover > flashC && cover > flashA && cover > flashB) lerpRGB(frame.veilCol, [0.5, 0.3, 0.1], [0.7, 0.42, 0.14], cover)
    else if (flashC >= flashA && flashC >= flashB) frame.veilCol.setRGB(1, 0.86, 0.6)
    else if (flashA >= flashB) frame.veilCol.setRGB(0.55, 0.9, 1)
    else frame.veilCol.setRGB(0.95, 0.72, 0.4)
    return frame
  }

  return { root, update, objects }
}
