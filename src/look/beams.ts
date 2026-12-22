import * as THREE from 'three'
import { fogU, GL } from './glsl'
import type { Look } from './look'
import { addCloud } from './points'

export interface BeamsOptions {
  n: number
  /** the way the light falls; every beam runs along it */
  dir: [number, number, number]
  /** linear RGB, HDR, added to what is behind */
  color: [number, number, number]
  /** length range of one beam */
  length: [number, number]
  /** width range of one beam */
  width: [number, number]
  /** beams start anywhere in a square this far either side of the axis */
  spread: number
  /** dust caught in the beams; 0 for none */
  motes?: number
  moteColor?: [number, number, number]
}

/**
 * Light falling through, as soft ribbons. Each ribbon turns around its own axis to face the camera, so the beams
 * read from every angle of an orbiting view (`addLightShafts` is a flat, side-view version). Uses `look.RR` for
 * placement, so call it in a fixed order.
 */
export function addBeams(look: Look, parent: THREE.Object3D, o: BeamsOptions) {
  const { RR, rnd } = look
  const V = o.n * 4
  const pos = new Float32Array(V * 3), ax = new Float32Array(V * 3), uv = new Float32Array(V * 2)
  const sd = new Float32Array(V), wd = new Float32Array(V), idx: number[] = []
  const D = new THREE.Vector3(...o.dir).normalize()
  for (let i = 0; i < o.n; i++) {
    const c = [RR(-o.spread, o.spread), RR(2, 10), RR(-o.spread, o.spread)], len = RR(...o.length), w = RR(...o.width), s = rnd()
    for (let v = 0; v < 4; v++) {
      const along = v < 2 ? 0.5 : -0.5, side = v % 2 ? 1 : -1, k = i * 4 + v
      pos.set([c[0] + D.x * along * len, c[1] + D.y * along * len, c[2] + D.z * along * len], k * 3)
      ax.set([D.x, D.y, D.z], k * 3)
      uv.set([side * 0.5 + 0.5, 0.5 - along], k * 2)
      sd[k] = s
      wd[k] = w * side
    }
    const b = i * 4
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aAx', new THREE.BufferAttribute(ax, 3))
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  g.setAttribute('aSeed', new THREE.BufferAttribute(sd, 1))
  g.setAttribute('aW', new THREE.BufferAttribute(wd, 1))
  g.setIndex(idx)
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: look.u.uTime, uCol: { value: new THREE.Color().setRGB(...o.color) }, ...fogU() },
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader:
      GL +
      `attribute vec3 aAx; attribute float aSeed, aW; varying vec2 vUv; varying float vSeed, vFog;
      void main(){ vec3 toC=normalize(cameraPosition-position); vec3 sd=normalize(cross(aAx,toC));
        vec3 p=position+sd*aW; vUv=uv; vSeed=aSeed; vec4 mv=viewMatrix*vec4(p,1.); vFog=fogF(-mv.z)*.6; gl_Position=projectionMatrix*mv; }`,
    fragmentShader:
      GL +
      `uniform float uTime; uniform vec3 uCol; varying vec2 vUv; varying float vSeed, vFog;
      void main(){ float x=vUv.x, y=vUv.y;
        float edge=smoothstep(0.,.45,x)*(1.-smoothstep(.55,1.,x));
        float n=fbm(vec2(x*4.+vSeed*20., y*2.4-uTime*.03+vSeed*5.));
        float a=edge*pow(max(y,0.),1.3)*smoothstep(0.,.25,y)*(.25+1.1*n*n)*(.7+.3*sin(uTime*.3+vSeed*30.));
        gl_FragColor=vec4(uCol*a*(1.-vFog),1.); }`,
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.frustumCulled = false
  mesh.renderOrder = 1
  parent.add(mesh)

  // dust caught in the light
  if (o.motes)
    addCloud(look, parent, {
      n: o.motes,
      sample: () => {
        const t = RR(-15, 15), c = [RR(-o.spread, o.spread), 0, RR(-o.spread, o.spread)]
        return [c[0] + D.x * t + gauss(rnd) * 1.2, D.y * t + RR(-2, 4), c[2] + D.z * t + gauss(rnd) * 1.2]
      },
      color: o.moteColor ?? [1, 1, 1],
      size: [0.04, 0.12],
      alpha: [0.4, 1],
      shape: 2,
      mode: 4,
      order: 3,
    })
  return mesh
}

/** A standard normal draw from a uniform source (Box–Muller). */
const gauss = (rnd: () => number) => Math.sqrt(-2 * Math.log(Math.max(rnd(), 1e-9))) * Math.cos(6.2831853 * rnd())
