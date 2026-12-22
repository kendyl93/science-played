import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'

export interface Post {
  /** Render the scene through bloom, tone mapping, chromatic fringe, vignette and grain. */
  render(): void
  /** Size in CSS pixels; `dpr` is the pixel ratio the renderer draws at. */
  setSize(width: number, height: number, dpr: number): void
  /** Look time, so the grain moves. */
  setTime(t: number): void
  /** Change the bloom while running (strength, radius, threshold); a mission lifts it for a glow. */
  setBloom(strength: number, radius: number, threshold: number): void
  /** Change the colour grade while running. */
  setGrade(r: number, g: number, b: number): void
  /**
   * A ripple that runs out from the middle of the screen, with a lens swell: Matter 2's dive through a drop's skin. `strength` 0 is off
   * (the default, and what every other mission leaves it at); `radius` is where the ring is (0 the middle, 0.5 the screen's height
   * away), `width` how wide it is, `lens` how much the whole picture swells toward the middle (a refraction), all 0 to about 1.
   */
  setRipple(strength: number, radius: number, width: number, lens: number): void
  dispose(): void
}

export interface PostOptions {
  /** phones: no multisampling, bloom at half resolution */
  small: boolean
  /** colour grade, multiplied in at half strength. Default: a cool teal (Matter 1, the map, the planet view). */
  grade?: [number, number, number]
  /** 0..1, how much the corners darken. Default 0.7. */
  vignette?: number
  /** film grain strength. Default 0.045. */
  grain?: number
  /** UnrealBloomPass strength, radius, threshold. Default 0.55, 0.55, 0.85. */
  bloom?: [strength: number, radius: number, threshold: number]
}

/**
 * The post chain every mission shares: HDR scene → bloom (half resolution on phones) → tone map →
 * chromatic fringe + vignette + grain. The renderer must use ACES tone mapping; the output pass applies it.
 * A mission tunes the grade, vignette, grain and bloom to its own mood; the defaults are Matter 1's.
 */
export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, { small, grade, vignette, grain, bloom: bl }: PostOptions): Post {
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: small ? 0 : 4 })
  const composer = new EffectComposer(renderer, rt)
  composer.addPass(new RenderPass(scene, camera))
  // The approved look was tuned on three r170, whose UnrealBloomPass used smaller blur kernels and no
  // x3 gain in the composite. 0.55 here (vs 0.75 there) reproduces it on r187: measured against the
  // r170 render, wall highlights match within ~1%.
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), bl?.[0] ?? 0.55, bl?.[1] ?? 0.55, bl?.[2] ?? 0.85)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  const fin = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uGrade: { value: new THREE.Vector3(...(grade ?? [0.92, 1.02, 1.06])) },
      uVig: { value: vignette ?? 0.7 },
      uGrain: { value: grain ?? 0.045 },
      uRip: { value: new THREE.Vector4(0, 0, 0.1, 0) },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain; uniform vec2 uRes; uniform vec3 uGrade; uniform vec4 uRip; varying vec2 vUv;
    void main(){ vec2 uv=vUv;
      if(uRip.x>0.){
        // a ripple ring running out from the middle, and the picture swelling toward it like a lens
        vec2 q=(vUv-.5)*vec2(uRes.x/uRes.y,1.); float rr=length(q);
        float env=exp(-pow((rr-uRip.y)/max(uRip.z,.01),2.));
        float wave=sin((rr-uRip.y)*70.)*env*.016*uRip.x;
        uv+=normalize(q+vec2(1e-5))*wave*vec2(uRes.y/uRes.x,1.);
        uv=.5+(uv-.5)*(1.-uRip.w*uRip.x*(.3+env*.7)*.22);
      }
      vec2 d=uv-.5; float r2=dot(d,d); vec2 o=d*r2*.01;
      vec3 c=vec3(texture2D(tDiffuse,uv+o).r, texture2D(tDiffuse,uv).g, texture2D(tDiffuse,uv-o).b);
      c*=mix(1., smoothstep(.6,.05,r2*1.2), uVig);
      c=mix(c, c*uGrade, .5);
      float n=fract(sin(dot(floor(vUv*uRes)+fract(uTime*7.3)*91.7, vec2(12.9898,78.233)))*43758.5453);
      c+=(n-.5)*uGrain*(1.-dot(c,vec3(.33))*.6);
      gl_FragColor=vec4(c,1.); }`,
  })
  composer.addPass(fin)

  return {
    render: () => composer.render(),
    setSize(w, h, dpr) {
      composer.setPixelRatio(dpr)
      composer.setSize(w, h)
      bloom.setSize(Math.round((w * dpr) / (small ? 2 : 1.5)), Math.round((h * dpr) / (small ? 2 : 1.5)))
      fin.uniforms.uRes.value.set(w * dpr, h * dpr)
    },
    setTime: (t) => {
      fin.uniforms.uTime.value = t
    },
    setBloom(strength, radius, threshold) {
      bloom.strength = strength
      bloom.radius = radius
      bloom.threshold = threshold
    },
    setGrade(r, g, b) {
      fin.uniforms.uGrade.value.set(r, g, b)
    },
    setRipple(strength, radius, width, lens) {
      fin.uniforms.uRip.value.set(strength, radius, width, lens)
    },
    dispose: () => composer.dispose(),
  }
}
