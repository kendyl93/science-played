import * as THREE from 'three'
import { fogU, GL } from './glsl'
import type { Look, LookUniforms } from './look'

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

export interface CloudOptions {
  n: number
  /** where point `i` sits; called once per point, in order, so it may draw from `look.rnd` */
  sample(i: number): ArrayLike<number>
  /** base colour (linear RGB, HDR); each point is this times a random brightness between `minK` and 1 */
  color: ArrayLike<number>
  minK?: number
  size: [number, number]
  alpha: [number, number]
  /** see `Look.pointsMat` */
  shape: 0 | 1 | 2 | 3 | 4
  mode: 0 | 1 | 2 | 3 | 4 | 5
  order?: number
}

/** A point cloud drawn from a sampler: orbital dust, haze, motes, distant atoms. One draw call. */
export function addCloud(look: Look, parent: THREE.Object3D, o: CloudOptions) {
  const { RR, rnd } = look
  const g = pointsGeo(o.n), a = g.attributes
  const [r, gr, b] = [o.color[0], o.color[1], o.color[2]]
  for (let i = 0; i < o.n; i++) {
    const p = o.sample(i), k = RR(o.minK ?? 0.7, 1)
    a.position.setXYZ(i, p[0], p[1], p[2])
    a.aCol.setXYZ(i, r * k, gr * k, b * k)
    a.aSize.setX(i, RR(o.size[0], o.size[1]))
    a.aA.setX(i, RR(o.alpha[0], o.alpha[1]))
    a.aSeed.setX(i, rnd())
  }
  return addPoints(parent, g, look.pointsMat(o.shape, o.mode), o.order ?? 0)
}

/** Halos, bokeh, dust and electrons. See `Look.pointsMat`. */
export function pointsMat(u: LookUniforms, shape: number, mode = 0) {
  return new THREE.ShaderMaterial({
    defines: { SHAPE: shape, MODE: mode },
    uniforms: { uTime: u.uTime, uTint: u.uTint, uScale: u.uScale, uWash: u.uWash, uWashCol: u.uWashCol, uGain: { value: 1 }, ...fogU() },
    fog: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader:
      GL +
      `
    uniform float uTime, uScale, uGain, uWash; uniform vec3 uTint, uWashCol;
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
      #elif MODE==3
        // orbital dust: a quantum shimmer and a tiny jitter
        p+=vec3(sin(uTime*1.7+aSeed*91.), sin(uTime*1.3+aSeed*57.), cos(uTime*1.5+aSeed*33.))*.035;
        a*=.55+.45*sin(uTime*(1.5+aSeed*4.)+aSeed*80.);
      #elif MODE==4
        // motes through a wide volume: a slow rise with a lazy wander, wrapping in a 90-unit box (y -45..45)
        p.y=mod(p.y+uTime*(.12+aSeed*.25)+45., 90.)-45.;
        p.x+=sin(uTime*.11+aSeed*31.)*1.6; p.z+=cos(uTime*.09+aSeed*17.)*1.4;
        a*=.55+.45*sin(uTime*(1.+aSeed*2.)+aSeed*50.);
      #elif MODE==5
        // a distant layer: slow drift and a slow twinkle
        p.x+=sin(uTime*.04+aSeed*10.)*3.; p.y+=sin(uTime*.05+aSeed*7.)*2.;
        a*=.75+.25*sin(uTime*.6+aSeed*40.);
      #endif
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      #if MODE>=3
        // never thinner than a pixel and a half; a point that small fades instead of flickering
        float sz=aSize*uScale/max(-mv.z,.1);
        gl_PointSize=clamp(sz,1.5,420.);
        a*=min(1.,sz/1.5);
      #else
        gl_PointSize=min(aSize*uScale/-mv.z, 480.);
      #endif
      vCol=mix(col, uWashCol*dot(col,vec3(.3333)), uWash); vA=a*uGain*(1.-fogF(-mv.z));
    }`,
    fragmentShader: `
    varying vec3 vCol; varying float vA;
    void main(){
      float r=length(gl_PointCoord*2.-1.); if(r>1.) discard;
      vec3 tint=vCol;
      #if SHAPE==0
        float a=exp(-r*r*5.)*(1.-r);
      #elif SHAPE==1
        float a=smoothstep(1.,.8,r)*(.65+.35*smoothstep(.5,.95,r));
      #elif SHAPE==3
        float a=1.-smoothstep(.35,1.,r);
      #elif SHAPE==4
        // an electron: a gold disc with a hot white minus on it (a proton has its plus), on a sprite that always faces the camera.
        // The disc stays dim and the minus bright: a minus cut out of a bright disc fills in with its own bloom and halo.
        vec2 q=gl_PointCoord*2.-1.;
        float disc=1.-smoothstep(.8,.98,r);
        float bar=(1.-smoothstep(.24,.34,abs(q.y)))*(1.-smoothstep(.6,.7,abs(q.x)));
        float a=disc*(.36+.1*(1.-r)+.7*bar);
        // the minus is white-hot on an amber disc: it reads by colour as well as by brightness, even after bloom
        tint=mix(vCol,vec3(1.5,1.42,1.25),bar);
      #else
        float a=(exp(-r*r*16.)+exp(-r*r*3.5)*.2)*(1.-r)*(1.-r);
      #endif
      gl_FragColor=vec4(tint*a*vA,1.);
    }`,
  })
}
