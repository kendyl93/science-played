import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { GL } from './glsl'
import type { LookUniforms } from './look'
import { lin } from './util'

export interface RockMatOptions {
  /** caustic light on the surface */
  caus?: number
  /** fresnel rim glow */
  rim?: number
  /** glowing moss and specks */
  speck?: number
  /** base colour, linear RGB */
  base?: [number, number, number]
}

/** Rock material: MeshStandard + fbm bump, caustics, fresnel rim, glowing moss and specks. */
export function createRockMat(u: LookUniforms, { caus = 1, rim = 1, speck = 1, base = [0.03, 0.045, 0.055] }: RockMatOptions = {}) {
  const m = new THREE.MeshStandardMaterial({ color: lin(...base), roughness: 0.72, metalness: 0.15 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: u.uTime, uTint: u.uTint, uCaus: { value: caus }, uRimK: { value: rim }, uSpeck: { value: speck } })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=normalize(mat3(modelMatrix)*objectNormal);')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vWP; varying vec3 vWN; uniform float uTime,uCaus,uRimK,uSpeck; uniform vec3 uTint;\n' +
          GL.replace('uniform float fogDensity; uniform vec3 fogColor;', '').replace(/float fogF[^\n]*\n/, '') +
          `
        vec3 bumpN(vec3 sp, vec3 sn, float h, float k){
          vec3 sx=dFdx(sp), sy=dFdy(sp); vec3 r1=cross(sy,sn), r2=cross(sn,sx); float det=dot(sx,r1);
          vec2 dh=vec2(dFdx(h),dFdy(h))*k; return normalize(abs(det)*sn-sign(det)*(dh.x*r1+dh.y*r2)); }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        vec3 nGeo=normal;
        vec2 rq=vec2(vWP.x+vWP.z*.7, vWP.y-vWP.z*.5);
        float hgt=fbm(rq*.9)+.45*fbm(rq*2.7+3.);
        normal=bumpN(-vViewPosition, normal, hgt, .9);
        diffuseColor.rgb*=.35+1.1*smoothstep(.35,1.1,hgt);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 Vd=normalize(vViewPosition);
        float fr=pow(1.-clamp(dot(nGeo,Vd),0.,1.),3.5);
        float up=clamp(vWN.y,0.,1.);
        float c1=caus(vWP.xz*.55+vec2(0.,vWP.y*.1),uTime*.55)*.9+caus(vWP.xz*1.15+7.,uTime*.8)*.45;
        float c2=caus(vWP.xy*.42,uTime*.45);
        vec3 cc=vec3(.16,.62,.66)+uTint*.18;
        float cm=smoothstep(.3,.9,fbm(vWP.xz*.25+uTime*.02));
        totalEmissiveRadiance+=cc*(c1*up*up*.22*(.35+cm)+c2*(1.-up)*.012)*uCaus;
        totalEmissiveRadiance+=(vec3(.04,.36,.44)+uTint*.06)*fr*uRimK;
        float moss=smoothstep(.56,.74,fbm(vWP.xz*.7+vWP.y*.25+11.))*smoothstep(.45,.9,vWN.y);
        totalEmissiveRadiance+=vec3(.06,.55,.5)*moss*(.18+.08*sin(uTime*.9+vWP.x*.7))*uSpeck;
        float sp=vn(vWP.xy*1.9+vWP.z*1.3+vec2(0.,vWP.x*.4)); sp=smoothstep(.93,.985,sp)*(.55+.45*sin(uTime*1.3+vWP.x*3.1));
        totalEmissiveRadiance+=vec3(.25,1.1,1.2)*sp*uSpeck*.6;`,
      )
  }
  return m
}

// ---- 3D value noise on the CPU (terrain displacement) ----
function hash3(x: number, y: number, z: number) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
  return h - Math.floor(h)
}
function vnoise(x: number, y: number, z: number) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  let xf = x - xi, yf = y - yi, zf = z - zi
  xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); zf = zf * zf * (3 - 2 * zf)
  const l = (a: number, b: number, k: number) => a + (b - a) * k
  const c = (i: number, j: number, k: number) => hash3(xi + i, yi + j, zi + k)
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  )
}
export const fbm3 = (x: number, y: number, z: number) =>
  vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.15

export interface BlobOptions {
  /** superellipsoid exponent: lower is boxier */
  p?: number
  /** fbm displacement */
  disp?: number
  flatTop?: number | null
  flatBot?: number | null
  flatL?: number | null
  flatR?: number | null
  /** icosahedron subdivisions */
  detail?: number
}

/**
 * Organic rock: a superellipsoid blob plus fbm displacement. The flat* faces are pressed onto a
 * boundary, so a drawn rock can match the tiles a game's physics uses (a walkable top stays exactly
 * where the hero stands). `c` is the centre and `h` the half-extents.
 */
export function blobRock(
  c: [number, number, number],
  h: [number, number, number],
  seed: number,
  { p = 0.45, disp = 0.5, flatTop = null, flatBot = null, flatL = null, flatR = null, detail = 5 }: BlobOptions = {},
) {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail)
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  g = mergeVertices(g, 1e-4)
  const a = g.attributes.position as THREE.BufferAttribute
  const v = new THREE.Vector3()
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i).normalize()
    let x = Math.sign(v.x) * Math.pow(Math.abs(v.x), p) * h[0] + c[0]
    let y = Math.sign(v.y) * Math.pow(Math.abs(v.y), p) * h[1] + c[1]
    let z = Math.sign(v.z) * Math.pow(Math.abs(v.z), p) * h[2] + c[2]
    const d = (fbm3(x * 0.32 + seed, y * 0.32, z * 0.32) - 0.5) * 2 * disp + (fbm3(x * 1.1, y * 1.1 + seed, z * 1.1) - 0.5) * disp * 0.45
    x += v.x * d
    y += v.y * d * (flatTop !== null && v.y > 0.3 ? 0.15 : 1)
    z += v.z * d
    if (flatTop !== null && y > flatTop) y = flatTop + (y - flatTop) * 0.08
    if (flatBot !== null && y < flatBot) y = flatBot + (y - flatBot) * 0.08
    if (flatL !== null && x < flatL) x = flatL + (x - flatL) * 0.1
    if (flatR !== null && x > flatR) x = flatR + (x - flatR) * 0.1
    a.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  return g
}
