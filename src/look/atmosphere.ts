import * as THREE from 'three'
import { fogU, GL, NOISE3 } from './glsl'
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

/** The colours of a sky dome: a gradient, two nebulae and a glow in one direction. */
export interface SkyDomeTheme {
  top: THREE.Color
  mid: THREE.Color
  bottom: THREE.Color
  nebulaA: THREE.Color
  nebulaB: THREE.Color
  glow: THREE.Color
  /** where the glow sits, as a direction from the centre */
  glowDir: THREE.Vector3
}

/**
 * A sky sphere fixed in the world, for missions whose camera orbits (the atom): the haze turns with the view
 * instead of sticking to the screen like `addAtmosphere`'s gradient. It is drawn behind everything at the far plane.
 */
export function addSkyDome(look: Look, parent: THREE.Object3D, theme: SkyDomeTheme) {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: look.u.uTime,
      uTop: { value: theme.top },
      uMid: { value: theme.mid },
      uBot: { value: theme.bottom },
      uNA: { value: theme.nebulaA },
      uNB: { value: theme.nebulaB },
      uGlow: { value: theme.glow },
      uGlowDir: { value: theme.glowDir.clone().normalize() },
      ...fogU(),
    },
    vertexShader: `varying vec3 vD; void main(){ vD=position; gl_Position=(projectionMatrix*modelViewMatrix*vec4(position,1.)).xyww; }`,
    fragmentShader:
      GL +
      NOISE3 +
      `uniform float uTime; uniform vec3 uTop,uMid,uBot,uNA,uNB,uGlow,uGlowDir; varying vec3 vD;
      void main(){ vec3 d=normalize(vD);
        vec3 c=mix(uBot,uMid,smoothstep(-.7,0.,d.y)); c=mix(c,uTop,smoothstep(0.,.85,d.y));
        float n1=f3(d*2.1+vec3(uTime*.006,0.,0.)), n2=f3(d*4.3+vec3(3.1,-uTime*.008,1.7));
        c+=uNA*pow(max(n1-.38,0.)*2.2,2.)+uNB*pow(max(n2-.45,0.)*2.6,2.);
        c+=uGlow*pow(max(dot(d,uGlowDir),0.),6.);
        c*=.85+.3*n3(d*40.);
        gl_FragColor=vec4(c,1.); }`,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), m)
  sky.frustumCulled = false
  sky.renderOrder = -10
  parent.add(sky)
  return sky
}
