import * as THREE from 'three'
import { fogU, GL } from './glsl'
import type { Look } from './look'
import { addPoints, pointsGeo } from './points'
import { lin, sstep } from './util'

/** What the rig needs to pose Tardi: the hero's physics state, in world units. */
export interface TardiPose {
  x: number
  y: number
  vx: number
  vy: number
  /** half height of the collision box (the feet are at y - hh) */
  hh: number
  /** 1 faces right, -1 faces left */
  face: number
  /** curled into a tun */
  curl: boolean
  /** swimming: legs paddle faster */
  inLiquid: boolean
  /** walk cycle distance, grows while moving */
  walk: number
  /** 0..1 red hit flash */
  flash: number
}

export interface TardiRig {
  /** add this to the scene: body, tun, glow and lamp */
  root: THREE.Group
  /** pose and animate; call every frame with look time `clock` */
  update(pose: TardiPose, dt: number, clock: number): void
  /** aim the rim light; call after the camera has moved this frame */
  setView(camera: THREE.Camera): void
}

const TS = 0.8 // sized so the drawn body matches Tardi's collision box (1.1 × 0.84)

/**
 * Tardi the tardigrade: a translucent, segmented body with 8 clawed legs and glowing cells,
 * plus the tun (the curled-up form). Built in code, no assets.
 */
export function createTardi(look: Look): TardiRig {
  const { RR, small } = look
  const root = new THREE.Group()
  const uniforms = { uTime: look.u.uTime, uL: { value: new THREE.Vector3() }, uFlash: { value: 0 }, ...fogU() }
  const mat = new THREE.ShaderMaterial({
    uniforms,
    fog: true,
    vertexShader:
      GL +
      `attribute float aCr; varying vec3 vN, vV; varying vec2 vUv; varying float vCr, vD;
    void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; vUv=uv; vCr=aCr; vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
    fragmentShader:
      GL +
      `uniform float uTime, uFlash; uniform vec3 uL; varying vec3 vN, vV; varying vec2 vUv; varying float vCr, vD;
    void main(){ vec3 N=normalize(vN), V=normalize(vV), L=normalize(uL);
      float ndv=clamp(dot(N,V),0.,1.), fr=pow(1.-ndv,2.6);
      float wrap=clamp((dot(N,L)+.55)/1.55,0.,1.);
      float sk=vn(vUv*vec2(70.,26.))*.6+vn(vUv*vec2(150.,60.))*.4;
      vec3 skin=vec3(.9,.7,.66), warm=vec3(1.3,.52,.42), rim=vec3(.45,1.1,1.2);
      vec3 col=skin*(.03+.2*wrap)*(.82+.3*sk);
      col+=warm*pow(ndv,1.25)*.8*(1.-vCr*.85)*(.9+.2*sk);
      col+=vec3(1.,.3,.25)*vCr*.1;
      col+=rim*fr*2.1*(1.-vCr*.35);
      col+=vec3(.7,.95,1.)*pow(clamp(dot(-V,L)*.5+.5,0.,1.),3.)*fr*.5;
      col+=warm*smoothstep(.2,-.6,N.y)*.06;
      col=mix(col,vec3(2.2,.35,.25)*(.4+fr),uFlash*.75);
      gl_FragColor=vec4(mix(col,fogColor,fogF(vD)),1.); }`,
  })

  function bodyGeometry() {
    const NU = small ? 60 : 84, NV = small ? 30 : 42, BL = 1.7
    const ps: number[] = [], cr: number[] = [], uv: number[] = [], idx: number[] = []
    const creases = [0.2, 0.38, 0.56, 0.73, 0.86]
    for (let i = 0; i <= NU; i++) {
      const t = i / NU
      let r = 0.47 * Math.pow(Math.sin(Math.PI * t), 0.6)
      r *= 1 - 0.17 * sstep(0.72, 1, t)
      let c = 0
      for (const k of creases) c += Math.exp(-(((t - k) / 0.024) ** 2))
      r *= 1 - 0.08 * c
      for (let j = 0; j <= NV; j++) {
        const th = Math.PI + (j / NV) * Math.PI * 2
        let y = Math.cos(th) * r
        const z = Math.sin(th) * r * 1.08
        if (y < 0) y *= 0.62
        y += 0.05 * Math.sin(Math.PI * t)
        ps.push((t - 0.5) * BL, y, z)
        cr.push(c)
        uv.push(t, j / NV)
      }
    }
    for (let i = 0; i < NU; i++)
      for (let j = 0; j < NV; j++) {
        const a = i * (NV + 1) + j, b = a + NV + 1
        idx.push(a, a + 1, b, b, a + 1, b + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3))
    g.setAttribute('aCr', new THREE.Float32BufferAttribute(cr, 1))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }

  const tg = new THREE.Group()
  tg.scale.setScalar(TS)
  root.add(tg)
  const body = new THREE.Group()
  tg.add(body)
  body.add(new THREE.Mesh(bodyGeometry(), mat))

  const legGeo = new THREE.LatheGeometry(
    [[0, -0.39], [0.055, -0.375], [0.088, -0.33], [0.1, -0.26], [0.112, -0.15], [0.125, -0.02], [0.1, 0.08]].map((p) => new THREE.Vector2(p[0], p[1])),
    14,
  )
  legGeo.setAttribute('aCr', new THREE.Float32BufferAttribute(new Float32Array(legGeo.attributes.position.count), 1))
  const clawMat = new THREE.MeshBasicMaterial({ color: lin(0.5, 0.75, 0.8) })
  const clawGeo = new THREE.ConeGeometry(0.018, 0.09, 5)
  clawGeo.rotateZ(Math.PI * 0.62)
  clawGeo.translate(0.04, -0.39, 0)
  const legs: THREE.Group[] = []
  ;([[-0.72, -1], [-0.36, 0], [0, 1], [0.36, 2]] as const).forEach(([x, k]) => {
    for (const side of [1, -1]) {
      const piv = new THREE.Group()
      piv.position.set(x, -0.15, side * 0.24)
      piv.add(new THREE.Mesh(legGeo, mat))
      for (const dz of [-0.035, 0.035]) {
        const c = new THREE.Mesh(clawGeo, clawMat)
        c.position.z = dz
        piv.add(c)
      }
      piv.userData = { k, side, base: k < 0 ? -0.75 : 0 }
      body.add(piv)
      legs.push(piv)
    }
  })

  const eyeMat = new THREE.ShaderMaterial({
    vertexShader: `varying vec3 vN, vV, vO; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; vO=normal; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `varying vec3 vN, vV, vO; void main(){ float ndv=clamp(dot(normalize(vN),normalize(vV)),0.,1.);
    vec3 c=vec3(.004,.008,.018)+vec3(.05,.5,.55)*smoothstep(.1,-.7,vO.y)*ndv*.9+vec3(.2,.6,.7)*pow(1.-ndv,3.)*.6;
    gl_FragColor=vec4(c,1.); }`,
  })
  const eyes: THREE.Group[] = []
  const hiMat = new THREE.MeshBasicMaterial({ color: lin(5, 5, 5) })
  for (const side of [1, -1]) {
    const e = new THREE.Group()
    e.position.set(0.64, 0.17, side * 0.19)
    e.add(new THREE.Mesh(new THREE.SphereGeometry(0.125, 24, 16), eyeMat))
    const h1 = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), hiMat)
    h1.position.set(0.0, 0.055, side * 0.1 + 0.025)
    e.add(h1)
    const h2 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 6), hiMat)
    h2.position.set(0.055, -0.02, side * 0.105 + 0.02)
    e.add(h2)
    body.add(e)
    eyes.push(e)
  }
  {
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.017, 8, 20), new THREE.MeshBasicMaterial({ color: lin(1.2, 0.35, 0.45) }))
    mouth.position.set(0.835, 0.03, 0)
    mouth.rotation.y = Math.PI / 2
    body.add(mouth)
    const bg = pointsGeo(2), a = bg.attributes
    a.position.setXYZ(0, 0.56, 0.0, 0.27)
    a.position.setXYZ(1, 0.56, 0.0, -0.27)
    for (const i of [0, 1]) {
      a.aCol.setXYZ(i, 1.3, 0.32, 0.45)
      a.aSize.setX(i, 0.24)
      a.aA.setX(i, 0.8)
    }
    addPoints(body, bg, look.pointsMat(0, 0), 8)
    const cg = pointsGeo(28), ca = cg.attributes
    for (let i = 0; i < 28; i++) {
      const t = RR(0.12, 0.8), r = 0.3 * Math.sin(Math.PI * t), an = RR(0, 6.283)
      ca.position.setXYZ(i, (t - 0.5) * 1.7, Math.cos(an) * r * 0.45, Math.sin(an) * r * 0.7 + 0.1)
      ca.aCol.setXYZ(i, 1.4, RR(0.45, 0.8), 0.45)
      ca.aSize.setX(i, RR(0.06, 0.13))
      ca.aA.setX(i, RR(0.35, 0.8))
    }
    const cm = look.pointsMat(2, 0)
    cm.depthTest = false
    addPoints(body, cg, cm, 8)
  }

  // soft glow around Tardi (both forms)
  const glowG = pointsGeo(1)
  glowG.attributes.aCol.setXYZ(0, 0.25, 0.55, 0.6)
  glowG.attributes.aSize.setX(0, 2.6)
  glowG.attributes.aA.setX(0, 0.35)
  addPoints(root, glowG, look.pointsMat(0, 0), 1)

  // the tun: Tardi curled into a creased, dried-up ball
  const tun = (() => {
    const g = new THREE.SphereGeometry(0.4, 40, 28)
    const p = g.attributes.position as THREE.BufferAttribute, cr = new Float32Array(p.count)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) / 0.4, t = (x + 1) / 2
      let c = 0
      for (const k of [0.18, 0.34, 0.5, 0.66, 0.82]) c += Math.exp(-(((t - k) / 0.035) ** 2))
      const s = 1 - 0.07 * c
      p.setXYZ(i, p.getX(i) * (1 + 0.06 * (1 - Math.abs(x))), p.getY(i) * s * 0.94, p.getZ(i) * s)
      cr[i] = c
    }
    g.setAttribute('aCr', new THREE.BufferAttribute(cr, 1))
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, mat)
    m.visible = false
    root.add(m)
    return m
  })()

  const lamp = new THREE.PointLight(lin(0.6, 0.95, 1), 4, 0, 2)
  root.add(lamp)

  let tRot = -0.45, blink = 3

  return {
    root,
    update(t, dt, clock) {
      tg.visible = !t.curl
      tun.visible = t.curl
      const goal = t.face > 0 ? -0.45 : -Math.PI + 0.45
      tRot += (goal - tRot) * Math.min(1, dt * 9)
      tg.rotation.y = tRot
      const moving = !t.curl && (Math.abs(t.vx) > 0.2 || t.inLiquid) ? 1 : 0
      const tPhase = t.walk * 6
      const bob = t.inLiquid ? Math.sin(clock * 4) * 0.04 : 0.02 * Math.abs(Math.sin(tPhase)) * moving
      tg.position.set(t.x, t.y - t.hh + 0.5 * TS + bob, 0.1)
      body.rotation.z = 0.03 * Math.sin(tPhase) * moving + 0.02 * Math.sin(clock * 1.3)
      body.scale.set(1, 1 + 0.015 * Math.sin(clock * 2.4), 1)
      for (const l of legs) {
        const { k, side, base } = l.userData as { k: number; side: number; base: number }
        l.rotation.z = base + Math.sin(tPhase + k * 1.4 + (side > 0 ? 0 : Math.PI)) * (t.inLiquid ? 0.7 : 0.42) * (moving || 0.05)
      }
      blink -= dt
      const bl = blink < 0.12 && blink > 0 ? 0.12 : 1
      if (blink < 0) blink = RR(2.5, 5)
      for (const e of eyes) e.scale.y = bl
      tun.position.set(t.x, t.y, 0.1)
      if (t.curl) tun.rotation.z -= (t.vx * dt) / 0.38 + (t.vy ? 0.4 * dt : 0)
      uniforms.uFlash.value = t.flash > 0 ? t.flash / 0.35 : 0
      glowG.attributes.position.setXYZ(0, t.x, t.y, 0.1)
      glowG.attributes.position.needsUpdate = true
      lamp.position.set(t.x, t.y + 1, 1.4)
    },
    setView(camera) {
      uniforms.uL.value.set(-0.5, 0.8, 0.45).transformDirection(camera.matrixWorldInverse)
    },
  }
}
