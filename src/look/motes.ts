import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fogU, GL } from './glsl'
import type { Look } from './look'
import { addPoints, pointsGeo } from './points'

export interface Box {
  x: [number, number]
  y: [number, number]
  z: [number, number]
}

/**
 * Dust motes, animated on the GPU. They rise through y = -4..26 and wrap (the wrap range lives in
 * the point shader), so `box.y` should stay inside that.
 */
export function addDust(look: Look, parent: THREE.Object3D, box: Box) {
  const { RR, rnd, small } = look
  const n = small ? 1400 : 3600
  const g = pointsGeo(n), a = g.attributes
  for (let i = 0; i < n; i++) {
    a.position.setXYZ(i, RR(...box.x), RR(...box.y), RR(...box.z))
    const c = RR(0.35, 1)
    a.aCol.setXYZ(i, 0.55 * c, 0.9 * c, 1.0 * c)
    a.aSize.setX(i, RR(0.035, 0.1))
    a.aA.setX(i, RR(0.4, 1))
    a.aSeed.setX(i, rnd())
  }
  addPoints(parent, g, look.pointsMat(2, 1), 2)
}

/** Out-of-focus background atoms drifting in the fog, coloured from `palette`. */
export function addBokeh(look: Look, parent: THREE.Object3D, box: Box, palette: THREE.Color[]) {
  const { RR, rnd, small } = look
  const n = small ? 70 : 140
  const g = pointsGeo(n), a = g.attributes
  for (let i = 0; i < n; i++) {
    a.position.setXYZ(i, RR(...box.x), RR(...box.y), RR(...box.z))
    const s = palette[(rnd() * palette.length) | 0]
    a.aCol.setXYZ(i, s.r * 0.7, s.g * 0.7, s.b * 0.7)
    a.aSize.setX(i, RR(0.25, 1.1))
    a.aA.setX(i, RR(0.12, 0.4))
    a.aSeed.setX(i, rnd())
  }
  addPoints(parent, g, look.pointsMat(1, 2), 1)
}

/** Foreground motes that drift past the lens. Call `update` every frame after the camera has moved. */
export function addForegroundMotes(look: Look, parent: THREE.Object3D) {
  const { RR, rnd, small, reduced } = look
  const n = small ? 4 : 7
  const d: { x: number; y: number; z: number; v: number }[] = []
  const g = pointsGeo(n), a = g.attributes
  for (let i = 0; i < n; i++) {
    d.push({ x: RR(0, 1), y: RR(-0.45, 0.45), z: RR(22, 32), v: RR(0.012, 0.03) })
    a.aCol.setXYZ(i, 0.35, 0.85, 0.95)
    a.aSize.setX(i, RR(0.3, 0.7))
    a.aA.setX(i, RR(0.12, 0.25))
    a.aSeed.setX(i, rnd())
  }
  addPoints(parent, g, look.pointsMat(0, 0), 9)
  return {
    update(camera: THREE.PerspectiveCamera, dt: number) {
      const fa = g.attributes, tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      for (let i = 0; i < n; i++) {
        const m = d[i]
        m.x = (m.x + m.v * dt * (reduced ? 0.3 : 1)) % 1
        const dz = camera.position.z - m.z, hw = dz * tanH * camera.aspect
        fa.position.setXYZ(i, camera.position.x + (m.x * 2 - 1) * hw * 1.3, camera.position.y + m.y * dz * tanH * 2, m.z)
      }
      fa.position.needsUpdate = true
    },
  }
}

/** A shaft: x, (unused length), z, width. All shafts lean the same way and share one draw. */
export type ShaftDef = [x: number, len: number, z: number, width: number]

export function addLightShafts(look: Look, parent: THREE.Object3D, defs: ShaftDef[]) {
  const geos: THREE.BufferGeometry[] = []
  defs.forEach(([x, , z, wd], i) => {
    const g = new THREE.PlaneGeometry(wd, 34, 1, 1)
    g.translate(0, -17, 0)
    g.rotateZ(0.36)
    g.translate(x + 2, 25, z)
    g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(4).fill(i * 0.173 + 0.1), 1))
    geos.push(g)
  })
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: look.u.uTime, uTint: look.u.uTint, ...fogU() },
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader:
      GL +
      `attribute float aSeed; varying vec2 vUv; varying float vSeed, vFog;
      void main(){ vUv=uv; vSeed=aSeed; vec4 mv=modelViewMatrix*vec4(position,1.); vFog=fogF(-mv.z)*.55; gl_Position=projectionMatrix*mv; }`,
    fragmentShader:
      GL +
      `uniform float uTime; uniform vec3 uTint; varying vec2 vUv; varying float vSeed, vFog;
      void main(){ float x=vUv.x, y=vUv.y;
        float edge=smoothstep(0.,.45,x)*smoothstep(1.,.55,x);
        float n=fbm(vec2(x*4.+vSeed*20., y*2.2-uTime*.035+vSeed*5.));
        float a=edge*pow(y,1.4)*(.25+1.1*n*n)*(.7+.3*sin(uTime*.3+vSeed*30.));
        gl_FragColor=vec4((vec3(.05,.17,.19)+uTint*.012)*a*(1.-vFog),1.); }`,
  })
  const mesh = new THREE.Mesh(mergeGeometries(geos), m)
  mesh.renderOrder = 3
  parent.add(mesh)
}
