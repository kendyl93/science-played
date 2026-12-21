import * as THREE from 'three'
import { GL, fogU, lin, type Look } from '../look'

/**
 * A mission's stop on the path: a hexagonal crystal pad with a glowing hex top, a column of light over it, and a
 * dark crystal cage that holds it shut while the mission is locked. The look is by state: locked (cold, dim, caged),
 * open (teal) and done (amber, like a solid that has started to melt).
 */

export type StopState = 'locked' | 'open' | 'done'
/** the radius of the pad's flat top, in world units */
export const PAD_R = 1.75
/** how high the pad's top is above the lane */
export const PAD_H = 0.5

const COLORS: Record<StopState, THREE.Color> = {
  locked: lin(0.26, 0.4, 0.85).multiplyScalar(0.5),
  open: lin(0.15, 1.15, 1.0),
  done: lin(1.7, 0.85, 0.18),
}

export interface Pad {
  group: THREE.Group
  /** call every frame */
  update(dt: number): void
  /** where the pad is heading: its state, how shut the cage is (1 shut .. 0 gone), and whether it is the one picked */
  set(state: StopState, lock: number, selected: boolean): void
  /** jump straight to the target (used when the screen opens, so nothing fades in from nowhere) */
  snap(): void
}

const HEX_VERT = `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`

export function createPad(look: Look): Pad {
  const group = new THREE.Group()

  const base = new THREE.CylinderGeometry(PAD_R, PAD_R + 0.38, PAD_H, 6, 1)
  base.translate(0, PAD_H / 2, 0)
  const slab = new THREE.Mesh(base, look.rockMat({ caus: 1.2, rim: 1.5, speck: 0.6, base: [0.035, 0.07, 0.08] }))
  group.add(slab)

  // glowing top: a hex ring, a soft fill and, while picked, a ping that spreads outward
  const topU = { uTime: look.u.uTime, uC: { value: COLORS.locked.clone() }, uSel: { value: 0 }, uK: { value: 1 } }
  const top = new THREE.Mesh(
    new THREE.CircleGeometry(PAD_R, 6),
    new THREE.ShaderMaterial({
      uniforms: topU,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: HEX_VERT,
      fragmentShader: `uniform float uTime, uSel, uK; uniform vec3 uC; varying vec2 vP;
      void main(){
        vec2 p=vP/${PAD_R.toFixed(2)};
        float h=max(abs(p.x),abs(p.x)*.5+abs(p.y)*.866);
        float ring=smoothstep(.1,.0,abs(h-.86));
        float inner=smoothstep(.55,.86,h)*(1.-smoothstep(.86,.9,h))*.28;
        float ping=smoothstep(.07,.0,abs(h-fract(uTime*.55)))*(1.-fract(uTime*.55))*uSel;
        float pulse=.8+.2*sin(uTime*2.2);
        float a=(ring*(.9+uSel*.6)*pulse+inner*(.55+uSel*.45)+ping*.7)*uK;
        gl_FragColor=vec4(uC*a,1.);
      }`,
    }),
  )
  top.rotation.x = -Math.PI / 2
  // the cylinder's first corner points along +z, the circle's along +x: turn the circle a quarter so the hexes line up
  top.rotation.z = Math.PI / 2
  top.position.y = PAD_H + 0.012
  top.renderOrder = 2
  group.add(top)

  // the column of light
  const beamU = { uTime: look.u.uTime, uC: { value: COLORS.locked.clone() }, uK: { value: 0 }, ...fogU() }
  const beam = new THREE.Mesh(
    (() => {
      const g = new THREE.CylinderGeometry(0.95, 1.5, 11, 28, 1, true)
      g.translate(0, 5.5 + PAD_H, 0)
      return g
    })(),
    new THREE.ShaderMaterial({
      uniforms: beamU,
      fog: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader:
        GL +
        `varying vec2 vUv; varying vec3 vN, vV; varying float vF;
        void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=-mv.xyz; vF=fogF(-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader:
        GL +
        `uniform float uTime, uK; uniform vec3 uC; varying vec2 vUv; varying vec3 vN, vV; varying float vF;
        void main(){
          float ndv=abs(dot(normalize(vN),normalize(vV)));
          float soft=pow(ndv,1.4);
          float n=fbm(vec2(vUv.x*6.,vUv.y*2.2-uTime*.35));
          float a=pow(max(1.-vUv.y,0.),1.7)*soft*(.35+.9*n)*uK;
          gl_FragColor=vec4(uC*a*.55*(1.-vF),1.);
        }`,
    }),
  )
  beam.renderOrder = 3
  group.add(beam)

  // the cage: dark crystal bars with cold tips; it lifts and breaks into pieces when `lock` falls to 0
  const cageU = { uTime: look.u.uTime, uLock: { value: 1 }, ...fogU() }
  const cage = new THREE.Mesh(
    (() => {
      const g = new THREE.CylinderGeometry(PAD_R * 0.98, PAD_R * 1.12, 3.1, 12, 1, true)
      g.translate(0, 1.55 + PAD_H * 0.5, 0)
      return g
    })(),
    new THREE.ShaderMaterial({
      uniforms: cageU,
      fog: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader:
        GL +
        `uniform float uLock; varying vec2 vUv; varying vec3 vN, vV; varying float vF;
        void main(){ vUv=uv; vec3 p=position; p.y+=(1.-uLock)*(1.-uLock)*2.2; vec4 mv=modelViewMatrix*vec4(p,1.);
          vN=normalize(normalMatrix*normal); vV=-mv.xyz; vF=fogF(-mv.z); gl_Position=projectionMatrix*mv; }`,
      fragmentShader:
        GL +
        `uniform float uTime, uLock; varying vec2 vUv; varying vec3 vN, vV; varying float vF;
        void main(){
          float x=fract(vUv.x*12.);
          float bar=1.-smoothstep(.0,.11,min(x,1.-x));
          float y=vUv.y;
          float rings=1.-smoothstep(.0,.035,min(min(y,1.-y),abs(y-.5)*1.));
          float a=max(bar,rings*.9);
          float n=vn(vec2(vUv.x*24.,vUv.y*9.)+3.);
          if(n>uLock+.02) discard;
          float ndv=abs(dot(normalize(vN),normalize(vV)));
          float tip=smoothstep(.62,1.,y)*bar;
          vec3 c=vec3(.03,.06,.16)*(.6+ndv)+vec3(.3,.5,1.2)*(pow(max(1.-ndv,0.),2.)*.55+tip*.8);
          c+=vec3(1.5,.7,.15)*smoothstep(.12,.0,abs(n-uLock))*(1.-uLock>.01?1.:0.);
          gl_FragColor=vec4(mix(c,fogColor,vF),a*.92);
        }`,
    }),
  )
  cage.renderOrder = 4
  group.add(cage)

  let state: StopState = 'locked', lockT = 1, sel = false
  // current (eased) values
  let cur = 0, lockCur = 1, selCur = 0
  const order: Record<StopState, number> = { locked: 0, open: 1, done: 2 }
  const mix = new THREE.Color()

  function apply(dt: number | null) {
    const k = dt === null ? 1 : Math.min(1, dt * 5)
    cur += (order[state] - cur) * k
    selCur += ((sel ? 1 : 0) - selCur) * (dt === null ? 1 : Math.min(1, dt * 6))
    lockCur = lockT // the controller animates the lock itself
    // colour: locked -> open -> done
    if (cur <= 1) mix.copy(COLORS.locked).lerp(COLORS.open, cur)
    else mix.copy(COLORS.open).lerp(COLORS.done, cur - 1)
    topU.uC.value.copy(mix)
    beamU.uC.value.copy(mix)
    topU.uSel.value = selCur
    topU.uK.value = 0.35 + 0.65 * Math.min(1, cur + 0.2)
    // the beam rises with the pad's state: none while locked, a hint when open, bright when picked
    beamU.uK.value = Math.min(1, cur) * (0.12 + 0.55 * selCur)
    cageU.uLock.value = lockCur
    cage.visible = lockCur > 0.003
  }

  return {
    group,
    update: (dt) => apply(dt),
    set(s, lock, selected) {
      state = s
      lockT = lock
      sel = selected
    },
    snap: () => {
      cur = order[state]
      selCur = sel ? 1 : 0
      apply(null)
    },
  }
}
