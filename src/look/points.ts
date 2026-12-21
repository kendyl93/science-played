import * as THREE from 'three'
import { fogU, GL } from './glsl'
import type { LookUniforms } from './look'

/** Points that carry their own colour, size, alpha and seed per vertex. */
export function pointsGeo(n: number) {
  const g = new THREE.BufferGeometry()
  const dyn = (a: THREE.BufferAttribute) => a.setUsage(THREE.DynamicDrawUsage)
  g.setAttribute('position', dyn(new THREE.BufferAttribute(new Float32Array(n * 3), 3)))
  g.setAttribute('aCol', dyn(new THREE.BufferAttribute(new Float32Array(n * 3), 3)))
  g.setAttribute('aSize', dyn(new THREE.BufferAttribute(new Float32Array(n), 1)))
  g.setAttribute('aA', dyn(new THREE.BufferAttribute(new Float32Array(n), 1)))
  g.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(n), 1))
  return g
}

export function addPoints(parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, order = 0) {
  const p = new THREE.Points(g, m)
  p.frustumCulled = false
  p.renderOrder = order
  parent.add(p)
  return p
}

/** Halos, bokeh, dust and electrons. See `Look.pointsMat`. */
export function pointsMat(u: LookUniforms, shape: number, mode = 0) {
  return new THREE.ShaderMaterial({
    defines: { SHAPE: shape, MODE: mode },
    uniforms: { uTime: u.uTime, uTint: u.uTint, uScale: u.uScale, ...fogU() },
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader:
      GL +
      `
    uniform float uTime, uScale; uniform vec3 uTint;
    attribute vec3 aCol; attribute float aSize, aA, aSeed;
    varying vec3 vCol; varying float vA;
    void main(){
      vec3 p=position; vec3 col=aCol; float a=aA;
      #if MODE==1
        p.y=mod(p.y+uTime*(.06+aSeed*.14)+4., 30.)-4.;
        p.x+=sin(uTime*.11+aSeed*31.)*1.1; p.z+=cos(uTime*.09+aSeed*17.)*.8;
        a*=.55+.45*sin(uTime*(1.+aSeed*2.)+aSeed*50.);
      #elif MODE==2
        p.x+=sin(uTime*.05+aSeed*10.)*3.; p.y+=sin(uTime*.07+aSeed*7.)*1.4;
        col=mix(aCol,uTint*.6,.4);
      #endif
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=min(aSize*uScale/-mv.z, 480.);
      vCol=col; vA=a*(1.-fogF(-mv.z));
    }`,
    fragmentShader: `
    varying vec3 vCol; varying float vA;
    void main(){
      float r=length(gl_PointCoord*2.-1.); if(r>1.) discard;
      #if SHAPE==0
        float a=exp(-r*r*5.)*(1.-r);
      #elif SHAPE==1
        float a=smoothstep(1.,.8,r)*(.65+.35*smoothstep(.5,.95,r));
      #else
        float a=(exp(-r*r*16.)+exp(-r*r*3.5)*.2)*(1.-r)*(1.-r);
      #endif
      gl_FragColor=vec4(vCol*a*vA,1.);
    }`,
  })
}
