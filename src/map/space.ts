import * as THREE from 'three'
import { GL, addPoints, pointsGeo, type Look } from '../look'
import type { ChapterInfo } from '../data/chapters'
import type { Placed } from './layout'

/**
 * The deep-space layers of the map: nebula clouds (two parallax depths), a field of far stars, sparks that
 * orbit the planets, and the dotted route that links the chapters in book order.
 */

export interface Nebula {
  mesh: THREE.Mesh
  /** the window's aspect ratio */
  setAspect(a: number): void
  /** where each planet sits on screen at rest, in view-heights from the centre; and the camera's drift from rest */
  setPlanets(centres: THREE.Vector2[]): void
  setDrift(x: number, y: number): void
}

/**
 * Two layers of fbm cloud drawn full-screen behind everything. Each planet tints the cloud around it with its
 * book colour, so the whole map reads as five coloured regions of one nebula. The layers shift by different
 * amounts as the camera drifts, which gives them depth.
 */
export function createNebula(look: Look, chapters: readonly ChapterInfo[]): Nebula {
  const uG = chapters.map(() => new THREE.Vector2())
  const uC = chapters.map((c) => new THREE.Color(c.color))
  const uW = chapters.map((c) => (c.missions.some((m) => m.built) ? 0.3 : 0.08))
  const mat = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    uniforms: { uTime: look.u.uTime, uAsp: { value: 1.6 }, uOff: { value: new THREE.Vector2() }, uG: { value: uG }, uC: { value: uC }, uW: { value: uW } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,.9999,1.); }`,
    fragmentShader:
      GL +
      `uniform float uTime, uAsp; uniform vec2 uOff; uniform vec2 uG[5]; uniform vec3 uC[5]; uniform float uW[5];
      varying vec2 vUv;
      void main(){
        vec2 n=(vUv-.5)*vec2(uAsp,1.);
        vec3 acc=vec3(0.);
        for(int L=0;L<2;L++){
          float f=L==0?.12:.4, sc=L==0?1.5:2.7, fall=L==0?4.:8.;
          vec2 m=n+uOff*f;
          vec2 q=m*sc+vec2(uTime*.004*float(L+1),-uTime*.002);
          float w1=fbm(q+fbm(q*1.3+3.+float(L)*7.)*1.2);
          float cloud=smoothstep(.3,.82,w1);
          vec3 tint=vec3(.016,.018,.05);
          for(int i=0;i<5;i++){ vec2 d=m-uG[i]; tint+=uC[i]*uW[i]*exp(-dot(d,d)*fall); }
          acc+=tint*cloud*(L==0?.8:.5);
        }
        gl_FragColor=vec4(acc,1.);
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -9
  return {
    mesh,
    setAspect: (a) => void (mat.uniforms.uAsp.value = a),
    setPlanets: (cs) => cs.forEach((c, i) => uG[i].copy(c)),
    setDrift: (x, y) => mat.uniforms.uOff.value.set(x, y),
  }
}

/** Far stars on a big sphere, with a few bright ones. They twinkle and are not fogged. */
export function addStars(look: Look, parent: THREE.Object3D) {
  const { RR, rnd, small } = look
  const n = small ? 900 : 1900
  const g = pointsGeo(n), a = g.attributes
  const pal = [new THREE.Color(0.75, 0.85, 1), new THREE.Color(1, 0.95, 0.85), new THREE.Color(1, 0.78, 0.65), new THREE.Color(0.8, 0.78, 1)]
  const v = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    // a dome biased to the view direction, so few are wasted behind the camera
    v.set(RR(-1, 1) * 1.15, RR(-1, 1) * 0.9, -RR(0.6, 1)).normalize().multiplyScalar(RR(180, 300))
    a.position.setXYZ(i, v.x, v.y, v.z)
    const bright = rnd() < 0.05
    const c = pal[(rnd() * pal.length) | 0]
    const k = bright ? RR(0.9, 1.5) : RR(0.25, 0.8)
    a.aCol.setXYZ(i, c.r * k, c.g * k, c.b * k)
    a.aSize.setX(i, bright ? RR(0.9, 1.5) : RR(0.25, 0.55))
    a.aA.setX(i, 1)
    a.aSeed.setX(i, rnd())
  }
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: look.u.uTime, uScale: look.u.uScale },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uScale; attribute vec3 aCol; attribute float aSize, aA, aSeed; varying vec3 vC;
      void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*mv;
        float tw=.72+.28*sin(uTime*(.8+aSeed*2.6)+aSeed*60.);
        gl_PointSize=max(1.6,aSize*uScale/-mv.z); vC=aCol*tw; }`,
    fragmentShader: `varying vec3 vC; void main(){ float r=length(gl_PointCoord*2.-1.); if(r>1.) discard;
      float a=exp(-r*r*14.)+.2*exp(-r*r*3.)*(1.-r); gl_FragColor=vec4(vC*a,1.); }`,
  })
  addPoints(parent, g, m, 0)
}

/** Sparks that circle each planet on their own tilted orbit; one draw for all of them. `place` re-fits them to a layout. */
export function addAuras(look: Look, parent: THREE.Object3D, chapters: readonly ChapterInfo[]) {
  const { RR, rnd, small } = look
  const per = (lit: boolean) => (lit ? (small ? 22 : 34) : small ? 8 : 12)
  const lits = chapters.map((c) => c.missions.some((m) => m.built))
  let total = 0
  lits.forEach((l) => (total += per(l)))
  const g = new THREE.BufferGeometry()
  const pos = new Float32Array(total * 3), orb = new Float32Array(total * 4), col = new Float32Array(total * 3)
  const size = new Float32Array(total), alpha = new Float32Array(total), roll = new Float32Array(total)
  // per spark: which planet, the orbit radius and the size in planet radii
  const owner = new Uint8Array(total), radii = new Float32Array(total), sizes = new Float32Array(total)
  let k = 0
  chapters.forEach((c, ci) => {
    const base = new THREE.Color(c.color), lit = lits[ci]
    for (let i = 0; i < per(lit); i++, k++) {
      const dir = rnd() < 0.5 ? 1 : -1
      owner[k] = ci
      radii[k] = RR(1.35, 2.1)
      sizes[k] = RR(0.07, 0.2) / 2.4
      orb.set([0, dir * RR(0.12, 0.42), RR(0, 6.28), RR(0.25, 1)], k * 4)
      const c2 = base.clone().lerp(new THREE.Color(1, 1, 1), RR(0.1, 0.55))
      const b = lit ? RR(0.9, 1.7) : RR(0.35, 0.7)
      col.set([c2.r * b, c2.g * b, c2.b * b], k * 3)
      alpha[k] = lit ? RR(0.5, 1) : RR(0.25, 0.5)
      roll[k] = (ci * 1.7 + RR(-0.25, 0.25)) % 3.14
    }
  })
  const dyn = (a: THREE.BufferAttribute) => a.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('position', dyn(new THREE.BufferAttribute(pos, 3)))
  g.setAttribute('aOrb', dyn(new THREE.BufferAttribute(orb, 4)))
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 3))
  g.setAttribute('aSize', dyn(new THREE.BufferAttribute(size, 1)))
  g.setAttribute('aA', new THREE.BufferAttribute(alpha, 1))
  g.setAttribute('aRoll', new THREE.BufferAttribute(roll, 1))
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: look.u.uTime, uScale: look.u.uScale },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uScale; attribute vec4 aOrb; attribute vec3 aCol; attribute float aSize, aA, aRoll; varying vec3 vC; varying float vA;
      void main(){
        float a=aOrb.z+uTime*aOrb.y; float rad=aOrb.x;
        vec3 p=vec3(cos(a)*rad, sin(a)*rad*aOrb.w, sin(a)*rad*sqrt(1.-aOrb.w*aOrb.w));
        p=vec3(p.x*cos(aRoll)-p.y*sin(aRoll), p.x*sin(aRoll)+p.y*cos(aRoll), p.z);
        vec4 mv=modelViewMatrix*vec4(position+p,1.); gl_Position=projectionMatrix*mv;
        gl_PointSize=aSize*uScale/-mv.z; vC=aCol; vA=aA*(.65+.35*sin(uTime*1.7+aOrb.z*9.)); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float r=length(gl_PointCoord*2.-1.); if(r>1.) discard;
      float a=(exp(-r*r*10.)+.25*exp(-r*r*3.))*(1.-r); gl_FragColor=vec4(vC*a*vA,1.); }`,
  })
  addPoints(parent, g, m, 4)
  return {
    place(placed: readonly Placed[]) {
      for (let i = 0; i < total; i++) {
        const p = placed[owner[i]]
        pos[i * 3] = p.x
        pos[i * 3 + 1] = p.y
        pos[i * 3 + 2] = p.z
        orb[i * 4] = radii[i] * p.r
        size[i] = sizes[i] * p.r * 2.4
      }
      g.attributes.position.needsUpdate = true
      g.attributes.aOrb.needsUpdate = true
      g.attributes.aSize.needsUpdate = true
    },
  }
}

/**
 * Dotted line through the planets in book order, blending from one chapter's colour to the next.
 * `place` rebuilds the dots for a layout (a handful of points, so a rebuild on resize is cheap).
 */
export function addRoute(look: Look, parent: THREE.Object3D, chapters: readonly ChapterInfo[]) {
  const cols = chapters.map((c) => new THREE.Color(c.color))
  const tmp = new THREE.Color()
  const group = new THREE.Group()
  parent.add(group)
  const mat = look.pointsMat(2, 0)
  return {
    place(placed: readonly Placed[]) {
      for (const o of group.children) (o as THREE.Points).geometry.dispose()
      group.clear()
      const curve = new THREE.CatmullRomCurve3(placed.map((p) => new THREE.Vector3(p.x, p.y, p.z)), false, 'centripetal')
      const n = 110
      const kept: { p: THREE.Vector3; t: number }[] = []
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = curve.getPoint(t)
        // keep the dots out of the planets and their glow
        if (placed.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < q.r * 1.55)) continue
        kept.push({ p, t })
      }
      const g = pointsGeo(kept.length), a = g.attributes
      kept.forEach(({ p, t }, i) => {
        a.position.setXYZ(i, p.x, p.y, p.z)
        const s = t * (cols.length - 1), j = Math.min(cols.length - 2, Math.floor(s))
        tmp.copy(cols[j]).lerp(cols[j + 1], s - j)
        a.aCol.setXYZ(i, tmp.r * 1.1, tmp.g * 1.1, tmp.b * 1.1)
        a.aSize.setX(i, 0.09 + 0.05 * ((i * 37) % 7) / 7)
        a.aA.setX(i, 0.55)
        a.aSeed.setX(i, ((i * 53) % 11) / 11)
      })
      addPoints(group, g, mat, 3)
    },
  }
}
