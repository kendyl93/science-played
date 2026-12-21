import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fogU, GL } from './glsl'
import type { Look } from './look'
import { fbm3 } from './rock'
import { sstep } from './util'

/**
 * A seabed floor with caustics, flat at y≈0 along the play plane and rising into hills far from it.
 * `playWidth` is the x extent of the play area (0..playWidth).
 */
export function createSeabed(look: Look, { playWidth }: { playWidth: number }) {
  const small = look.small
  const g = new THREE.PlaneGeometry(170, 110, small ? 90 : 150, small ? 60 : 100)
  g.rotateX(-Math.PI / 2)
  g.translate(15, 0, -35)
  const p = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const near = sstep(3, 16, Math.abs(z + 0.5) + Math.max(0, -x) * 0.3 + Math.max(0, x - playWidth) * 0.3)
    let h = (fbm3(x * 0.07, z * 0.07, 3) - 0.45) * 9 * near + (fbm3(x * 0.6, z * 0.6, 1) - 0.5) * 0.35 * Math.max(near, 0.3)
    h -= Math.max(0, z - 3) * 0.28
    p.setY(i, Math.min(h, 7) - 0.14)
  }
  g.computeVertexNormals()
  return new THREE.Mesh(g, look.rockMat({ caus: 1.3, rim: 0.6 }))
}

/** A cluster of crystals: x, depth z, and how many shards. */
export type CrystalCluster = [x: number, z: number, count: number]

export interface CrystalOptions {
  /** the ground height under a shard (default: the flat seabed of the side-view missions) */
  groundY?: (x: number, z: number) => number
  /** size factor for a shard at (x, z) (default: the side-view missions' rule, bigger the farther behind the play plane) */
  scaleAt?: (x: number, z: number) => number
  /** how far a cluster spreads in x and z (default 2.4 and 1.4) */
  spread?: [number, number]
}

/** Glowing crystal shards on the seabed, one instanced draw. Clusters behind the play plane are scaled up. */
export function createCrystals(look: Look, clusters: CrystalCluster[], { groundY, scaleAt, spread = [2.4, 1.4] }: CrystalOptions = {}) {
  const { RR, small } = look
  const spots: [number, number, number][] = []
  for (const [cx, cz, n] of clusters)
    for (let i = 0; i < n * (small ? 0.6 : 1); i++) {
      const x = cx + RR(-spread[0], spread[0]), z = cz + RR(-spread[1], spread[1])
      spots.push([x, z, scaleAt ? scaleAt(x, z) : cz > 0 ? 0.5 : 1 + Math.max(0, -cz - 10) * 0.08])
    }
  const gb = new THREE.CylinderGeometry(1, 1.1, 0.78, 6, 1, true)
  gb.translate(0, 0.39, 0)
  const gt = new THREE.ConeGeometry(1, 0.22, 6, 1, true)
  gt.translate(0, 0.89, 0)
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: look.u.uTime, uTint: look.u.uTint, ...fogU() },
    fog: true,
    vertexShader:
      GL +
      `varying float vH, vF, vS; varying vec3 vN, vV;
      void main(){ vec4 wp=modelMatrix*instanceMatrix*vec4(position,1.); vec4 mv=viewMatrix*wp; vH=position.y; vS=fract(float(gl_InstanceID)*.618);
        vN=normalize(normalMatrix*mat3(instanceMatrix)*normal); vV=-mv.xyz; vF=fogF(-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader:
      GL +
      `uniform float uTime; uniform vec3 uTint; varying float vH, vF, vS; varying vec3 vN, vV;
      void main(){ float ndv=clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.), fr=pow(1.-ndv,2.), h=clamp(vH,0.,1.);
        vec3 glow=mix(vec3(.08,.95,.85), uTint*.6, .2)*(.75+.25*sin(uTime*1.2+vS*20.));
        vec3 c=vec3(.006,.016,.024)*(.5+ndv)+glow*(pow(h,6.)*1.4+fr*.08*h*h+.01*h);
        gl_FragColor=vec4(mix(c,fogColor,vF),1.); }`,
  })
  const mesh = new THREE.InstancedMesh(mergeGeometries([gb.toNonIndexed(), gt.toNonIndexed()]), m, spots.length)
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler()
  spots.forEach(([x, z, k], i) => {
    const h = RR(0.9, 3.8) * k, r = RR(0.14, 0.32) * k
    Q.setFromEuler(E.set(RR(-0.3, 0.3), RR(0, 6), RR(-0.35, 0.35)))
    M.compose(new THREE.Vector3(x, (groundY ? groundY(x, z) : 0) - 0.4, z), Q, new THREE.Vector3(r, h, r))
    mesh.setMatrixAt(i, M)
  })
  return mesh
}
