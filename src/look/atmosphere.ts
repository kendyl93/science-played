import * as THREE from 'three'
import { fogU, GL } from './glsl'
import type { Look } from './look'

/** The mood of a mission: fog, sky gradient and the two base lights. Matter 1 is a dark seabed. */
export interface AtmosphereTheme {
  fogColor: THREE.Color
  /** exp² fog density at the reference camera distance; see `Atmosphere.setFogScale` */
  fogDensity: number
  /** sky gradient, bottom to top */
  sky: { bottom: THREE.Color; mid: THREE.Color; top: THREE.Color; glow: THREE.Color }
  hemisphere: { sky: THREE.Color; ground: THREE.Color; intensity: number }
  sun: { color: THREE.Color; intensity: number; position: [number, number, number] }
}

export interface Atmosphere {
  fog: THREE.FogExp2
  /** keep the fog's look when the camera moves back: density = base * 35 / cameraDistance */
  setFogScale(cameraDistance: number): void
}

/** Adds the sky gradient (full-screen, behind everything) and the base lights to `parent`. */
export function addAtmosphere(look: Look, parent: THREE.Object3D, theme: AtmosphereTheme): Atmosphere {
  const fog = new THREE.FogExp2(theme.fogColor, theme.fogDensity)
  const m = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: false,
    uniforms: {
      uTime: look.u.uTime,
      uTint: look.u.uTint,
      uBot: { value: theme.sky.bottom },
      uMid: { value: theme.sky.mid },
      uTop: { value: theme.sky.top },
      uGlow: { value: theme.sky.glow },
      ...fogU(),
    },
    fog: false,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,.9999,1.); }`,
    fragmentShader:
      GL +
      `uniform float uTime; uniform vec3 uTint, uBot, uMid, uTop, uGlow; varying vec2 vUv;
    void main(){ float y=vUv.y;
      vec3 c=mix(uBot,uMid,smoothstep(0.,.5,y)); c=mix(c,uTop,smoothstep(.5,1.,y));
      c+=uGlow*exp(-2.6*length((vUv-vec2(.22,1.08))*vec2(1.3,1.)));
      c+=uTint*.012*exp(-6.*pow(y-.42,2.));
      c*=.85+.3*fbm(vUv*vec2(4.,2.5)+vec2(uTime*.01,0.));
      gl_FragColor=vec4(c,1.); }`,
  })
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)
  bg.frustumCulled = false
  bg.renderOrder = -10
  parent.add(bg)

  parent.add(new THREE.HemisphereLight(theme.hemisphere.sky, theme.hemisphere.ground, theme.hemisphere.intensity))
  const sun = new THREE.DirectionalLight(theme.sun.color, theme.sun.intensity)
  sun.position.set(...theme.sun.position)
  parent.add(sun)

  return {
    fog,
    setFogScale: (d) => {
      fog.density = (theme.fogDensity * 35) / d
    },
  }
}
