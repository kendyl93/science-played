import * as THREE from 'three'
import {
  Look, addAtmosphere, addBokeh, addDust, addLightShafts, addPoints, blobRock, clamp, createCrystals, createTardi, lin, pointsGeo, sstep,
  type AtmosphereTheme, type CrystalCluster,
} from '../look'
import type { ChapterInfo } from '../data/chapters'
import { FOV, frameCamera, type FramePose } from './frame'
import { PAD_H, PAD_R, createPad, type Pad, type StopState } from './pads'
import { buildPath, type PlanetPath } from './path'
import { createSurface } from './surface'

/** The Matter planet seen from the surface: a deep seabed teal, a little lighter at the far edge so hills show. */
const THEME: AtmosphereTheme = {
  fogColor: lin(0.004, 0.028, 0.042),
  fogDensity: 0.024,
  sky: { top: lin(0.002, 0.008, 0.022), mid: lin(0.004, 0.03, 0.045), bottom: lin(0.002, 0.012, 0.02), glow: lin(0.02, 0.12, 0.14) },
  hemisphere: { sky: lin(0.1, 0.35, 0.42), ground: lin(0.006, 0.012, 0.018), intensity: 0.5 },
  sun: { color: lin(0.6, 0.95, 1.0), intensity: 2.2, position: [-14, 30, 12] },
}

/** the hero is drawn a bit larger than its mission size, so it reads from the camera's distance */
const HERO_SCALE = 1.9
/** world height of the label anchor above a stop, so it clears the hero */
const LABEL_Y = 4.1

/** A stop on the screen, in CSS pixels. The label hangs from (x, y); (cx, cy, r) is the pad, the tap target. */
export interface StopScreen {
  id: string
  x: number
  y: number
  cx: number
  cy: number
  r: number
}

export interface PlanetWorld {
  root: THREE.Group
  fog: THREE.FogExp2
  readonly time: number
  readonly path: PlanetPath
  /** one per mission, in order; refreshed every frame */
  readonly screen: readonly StopScreen[]
  /** where the camera is in its arrival or departure, 0..1, and which of the two it is (for the veil) */
  readonly flight: { mode: 'arrive' | 'idle' | 'leave'; k: number }
  resize(width: number, height: number, dpr: number): void
  update(dt: number): void
  setPointer(nx: number, ny: number): void
  /** the stop under a point (CSS pixels), with a forgiving radius for fingers */
  pick(x: number, y: number): string | null
  /** arrive from above; `soft` is a shorter, gentler arrival (not from the universe map) */
  arrive(soft: boolean): void
  /** fly up and away; `done` is called when it has finished */
  leave(done: () => void): void
  /** put the hero on the path (no walk) */
  placeHero(s: number): void
  /** the hero's place and speed this frame (arc length, signed speed along the path) */
  setHero(s: number, v: number): void
  /** how a stop looks: its state, how shut its cage is (1..0) and whether it is the picked one */
  setStop(index: number, state: StopState, lock: number, selected: boolean): void
  /** snap every pad to its target (when the screen opens) */
  snapStops(): void
  /** the lane's colours: amber up to `done`, teal up to `reach`, dim beyond; `pulse` is a travelling bright spot */
  setLane(done: number, reach: number, pulse: number): void
  /** a shower of sparks over a stop: 'star' is gold and short, 'unlock' is teal and big */
  burst(index: number, kind: 'star' | 'unlock'): void
}

/**
 * Builds the surface of the Matter planet from the shared look: the crystal ground with its lane, scenery, the depth
 * layers, the pads, and the hero. The camera is driven here too: a 3/4 view that fits the whole path, a slow sway,
 * and the flights in and out.
 */
export function createPlanetWorld(opts: { small: boolean; reduced: boolean }, camera: THREE.PerspectiveCamera, chapter: ChapterInfo): PlanetWorld {
  const look = new Look({ ...opts, tint: lin(0.1, 1.0, 0.95) })
  const { small, reduced, RR, rnd, u: U } = look
  const root = new THREE.Group()
  const atm = addAtmosphere(look, root, THEME)
  const add = <T extends THREE.Object3D>(o: T) => (root.add(o), o)
  const color = new THREE.Color(chapter.color)

  const path = buildPath(chapter.missions.length)
  const surface = createSurface(look, path, color)
  add(surface.mesh)
  const { heightAt } = surface

  // ---- scenery (order matters: it shares the look's random source) ----
  const mid = path.at(path.length / 2)
  const farSide = (): [number, number] => {
    // a spot some way off the lane, on a random side, along the path
    const s = RR(-4, path.length + 6)
    const p = path.at(s), t = path.tangent(s)
    const d = (rnd() < 0.5 ? -1 : 1) * RR(4.8, 17)
    return [p.x - t.z * d, p.z + t.x * d]
  }

  const rockMat = look.rockMat({ caus: 0.9, rim: 1.2 })
  const nRocks = small ? 7 : 11
  for (let i = 0; i < nRocks; i++) {
    let [x, z] = farSide()
    // keep rocks off the stops (their labels and the hero need the space) and off the lane
    for (let tries = 0; tries < 8 && path.stops.some((st) => Math.hypot(x - st.x, z - st.z) < 9.5); tries++) [x, z] = farSide()
    const s = RR(0.9, 2.2)
    const y = heightAt(x, z)
    add(new THREE.Mesh(blobRock([x, y + s * 0.35, z], [s * 1.2, s * 0.8, s], 30 + i, { disp: 0.85, p: 0.5, flatBot: y - 0.1, detail: small ? 3 : 4 }), rockMat))
  }

  // crystal clusters: near ones low, far ones grow into spires that stand against the fog
  const clusters: CrystalCluster[] = []
  for (let i = 0; i < (small ? 12 : 20); i++) {
    const s = RR(-8, path.length + 10)
    const p = path.at(s), t = path.tangent(s)
    const d = (rnd() < 0.5 ? -1 : 1) * RR(7, 50)
    clusters.push([p.x - t.z * d, p.z + t.x * d, (6 + RR(0, 6)) | 0])
  }
  // a few crystals tuck in beside each pad
  path.stops.forEach((st, i) => {
    const t = path.tangent(path.stopS[i])
    for (const side of [-1, 1]) clusters.push([st.x - t.z * side * 3.7, st.z + t.x * side * 3.7, 3])
  })
  const dist = (x: number, z: number) => path.nearest(x, z, 60).d
  add(createCrystals(look, clusters, { groundY: heightAt, scaleAt: (x, z) => 0.7 + Math.max(0, dist(x, z) - 6) * 0.075, spread: [2.4, 2.4] }))

  // ---- depth layers: dust, drifting bokeh atoms, light shafts, motes in front of the lens ----
  const x0 = path.at(0).x - 40, x1 = path.at(path.length).x + 40
  addDust(look, root, { x: [x0, x1], y: [-4, 26], z: [mid.z - 50, mid.z + 40] })
  addBokeh(look, root, { x: [x0 - 20, x1 + 20], y: [4, 36], z: [mid.z - 100, mid.z - 30] }, [lin(0.1, 0.9, 0.8), lin(0.2, 0.6, 1.0), lin(1.6, 0.8, 0.15)])
  // shafts lean one way and face the camera, so they sit in a group that turns with the camera's side
  const shafts = new THREE.Group()
  shafts.position.set(mid.x, 0, mid.z)
  add(shafts)
  addLightShafts(look, shafts, [[-22, 7, -16, 4.5], [-6, 12, -26, 6], [12, 9, -14, 3.4], [26, 14, -30, 7], [4, 6, -4, 2.6], [-14, 8, 6, 2.4], [20, 5, 8, 2.2]])

  // foreground motes drift past the lens; they are placed in the camera's own space
  const fg = (() => {
    const n = small ? 5 : 9
    const g = pointsGeo(n), a = g.attributes
    const st: { x: number; y: number; d: number; v: number }[] = []
    for (let i = 0; i < n; i++) {
      st.push({ x: RR(0, 1), y: RR(-0.5, 0.5), d: RR(7, 16), v: RR(0.01, 0.03) })
      a.aCol.setXYZ(i, 0.35, 0.9, 0.95)
      a.aSize.setX(i, RR(0.25, 0.6))
      a.aA.setX(i, RR(0.12, 0.28))
      a.aSeed.setX(i, rnd())
    }
    addPoints(root, g, look.pointsMat(0, 0), 9)
    const v = new THREE.Vector3()
    return {
      update(dt: number) {
        const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
        for (let i = 0; i < n; i++) {
          const m = st[i]
          m.x = (m.x + m.v * dt * (reduced ? 0.3 : 1)) % 1
          const hh = m.d * tanH
          v.set((m.x * 2 - 1) * hh * camera.aspect * 1.2, m.y * hh * 2, -m.d).applyMatrix4(camera.matrixWorld)
          a.position.setXYZ(i, v.x, v.y, v.z)
        }
        a.position.needsUpdate = true
      },
    }
  })()

  // ---- the stops ----
  const pads: Pad[] = chapter.missions.map((_, i) => {
    const pad = createPad(look)
    pad.group.position.set(path.stops[i].x, 0, path.stops[i].z)
    pad.group.rotation.y = RR(0, 1)
    add(pad.group)
    return pad
  })
  /** how far above the lane a point on the path stands: the pads are raised */
  const standY = (x: number, z: number) => {
    let h = 0
    for (const st of path.stops) h = Math.max(h, PAD_H * sstep(PAD_R + 0.5, PAD_R - 0.35, Math.hypot(x - st.x, z - st.z)))
    return h
  }

  // ---- the hero: Tardi, in a holder that moves and turns along the path ----
  const hero = new THREE.Group()
  hero.scale.setScalar(HERO_SCALE)
  add(hero)
  const rig = createTardi(look)
  hero.add(rig.root)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vP; void main(){ float r=length(vP*vec2(.8,1.25))/1.3; gl_FragColor=vec4(0.,0.,0.,.5*smoothstep(1.,.15,r)); }`,
    }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.02
  shadow.renderOrder = 1
  hero.add(shadow)
  const pose = { x: 0, y: 0.42, vx: 0, vy: 0, hh: 0.42, face: 1, curl: false, inLiquid: false, walk: 0, flash: 0 }
  let heroS = 0, heroV = 0, heading = 0

  // ---- sparks ----
  const SP = 140
  const spG = pointsGeo(SP)
  const sp = Array.from({ length: SP }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1 }))
  addPoints(root, spG, look.pointsMat(2, 0), 6)
  let spNext = 0
  function emit(x: number, y: number, z: number, n: number, speed: number, up: number, c: [number, number, number], size: number, life: number) {
    for (let k = 0; k < n; k++) {
      const p = sp[spNext++ % SP]
      const a = RR(0, 6.283), r = RR(0.3, 1) * speed
      p.x = x; p.y = y; p.z = z
      p.vx = Math.cos(a) * r; p.vz = Math.sin(a) * r; p.vy = up * RR(0.5, 1.2)
      p.life = p.max = life * RR(0.6, 1)
      const i = sp.indexOf(p), at = spG.attributes
      at.aCol.setXYZ(i, c[0], c[1], c[2])
      at.aSize.setX(i, size * RR(0.6, 1.3))
    }
  }
  function stepSparks(dt: number) {
    const at = spG.attributes
    for (let i = 0; i < SP; i++) {
      const p = sp[i]
      if (p.life <= 0) {
        at.aA.setX(i, 0)
        continue
      }
      p.life -= dt
      p.vy -= 7 * dt
      p.vx *= 1 - 1.4 * dt; p.vz *= 1 - 1.4 * dt
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
      const f = clamp(p.life / p.max, 0, 1)
      at.position.setXYZ(i, p.x, p.y, p.z)
      at.aA.setX(i, f * f)
    }
    at.position.needsUpdate = true
    at.aA.needsUpdate = true
    at.aCol.needsUpdate = true
    at.aSize.needsUpdate = true
  }

  // ---- camera ----
  const screen: StopScreen[] = chapter.missions.map((m) => ({ id: m.id, x: 0, y: 0, cx: 0, cy: 0, r: 0 }))
  const flight = { mode: 'arrive' as 'arrive' | 'idle' | 'leave', k: 0 }
  let flightLen = 2.4, leaveDone: (() => void) | null = null
  let w = 1, h = 1, time = 0
  let ptrX = 0, ptrY = 0, ptrTX = 0, ptrTY = 0
  let rest: FramePose = { yaw: 0, target: new THREE.Vector3(), dist: 50, position: new THREE.Vector3(0, 40, 40) }

  const framePoints = () => {
    const pts: { x: number; y: number; z: number }[] = []
    for (const st of path.stops) {
      for (const [dx, dz] of [[-2.2, 0], [2.2, 0], [0, -2.2], [0, 2.2]]) pts.push({ x: st.x + dx, y: 0, z: st.z + dz })
      pts.push({ x: st.x, y: LABEL_Y + 1.4, z: st.z })
    }
    // a stretch of path on either side, and the swings between stops
    for (let s = path.stopS[0] - 3.5; s <= path.stopS[path.stopS.length - 1] + 7; s += 2.5) {
      const p = path.at(s)
      pts.push({ x: p.x, y: 0, z: p.z })
    }
    return pts
  }

  function resize(width: number, height: number, dpr: number) {
    w = width
    h = height
    camera.fov = FOV
    camera.aspect = width / height
    camera.near = 0.5
    camera.far = 600
    camera.updateProjectionMatrix()
    const side = Math.min(70, Math.max(46, width * 0.09)) + 56
    rest = frameCamera({
      points: framePoints(),
      width,
      height,
      margin: { left: side, right: side, top: 92, bottom: 64 },
    })
    shafts.rotation.y = rest.yaw
    U.uScale.value = (height * dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(FOV / 2)))
    atm.setFogScale(rest.dist)
  }

  const high = new THREE.Vector3()
  const lookAtV = new THREE.Vector3()
  const right = new THREE.Vector3()
  const v3 = new THREE.Vector3()
  const ease = (k: number) => 1 - Math.pow(1 - k, 3)

  function placeCamera(dt: number) {
    ptrX += (ptrTX - ptrX) * Math.min(1, dt * 2.5)
    ptrY += (ptrTY - ptrY) * Math.min(1, dt * 2.5)
    const sway = reduced ? 0 : 1
    right.set(Math.cos(rest.yaw), 0, -Math.sin(rest.yaw))
    const ox = (ptrX * 1.2 + Math.sin(time * 0.12) * 0.7) * sway
    const oy = (ptrY * 0.8 + Math.sin(time * 0.15 + 1) * 0.35) * sway
    // straight above the path's middle, a hair toward the camera's side so the view is never degenerate
    high.copy(rest.target)
    high.y += rest.dist * 1.05
    high.x += Math.sin(rest.yaw) * rest.dist * 0.2
    high.z += Math.cos(rest.yaw) * rest.dist * 0.2
    let a = 0 // how far toward `high` the camera is, 0 at rest
    if (flight.mode === 'arrive') a = 1 - ease(flight.k)
    else if (flight.mode === 'leave') a = flight.k * flight.k * flight.k
    camera.position.copy(rest.position).lerp(high, a)
    camera.position.addScaledVector(right, ox * (1 - a)).addScaledVector(v3.set(0, 1, 0), oy * (1 - a))
    lookAtV.copy(rest.target)
    camera.lookAt(lookAtV)
    camera.updateMatrixWorld()
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
  }

  const anchor = new THREE.Vector3()
  function project(x: number, y: number, z: number) {
    anchor.set(x, y, z).project(camera)
    return { x: (anchor.x * 0.5 + 0.5) * w, y: (-anchor.y * 0.5 + 0.5) * h }
  }

  let laneDone = -10, laneReach = 0, lanePulse = -100

  function update(dtRaw: number) {
    const dt = Math.min(dtRaw, 0.05)
    time += dt * (reduced ? 0.4 : 1)
    U.uTime.value = time

    if (flight.mode !== 'idle') {
      flight.k = Math.min(1, flight.k + dt / flightLen)
      if (flight.k >= 1) {
        if (flight.mode === 'arrive') flight.mode = 'idle'
        else {
          const d = leaveDone
          leaveDone = null
          d?.()
        }
      }
    }

    surface.u.uDone.value = laneDone
    surface.u.uReach.value = laneReach
    surface.u.uPulse.value = lanePulse
    for (const p of pads) p.update(dt)

    // the hero
    const at = path.at(heroS), tn = path.tangent(heroS)
    const dir = heroV < -0.2 ? -1 : 1
    const want = Math.atan2(-tn.z * dir, tn.x * dir)
    let dh = want - heading
    dh = Math.atan2(Math.sin(dh), Math.cos(dh))
    if (Math.abs(heroV) > 0.2) heading += dh * Math.min(1, dt * 9)
    else heading += dh * Math.min(1, dt * 2.5)
    hero.position.set(at.x, standY(at.x, at.z), at.z)
    hero.rotation.y = heading
    pose.vx = Math.abs(heroV)
    pose.walk += Math.abs(heroV) * dt * 0.55
    rig.update(pose, dt, time)

    placeCamera(dt)
    rig.setView(camera)
    fg.update(dt)
    stepSparks(dt)

    // screen positions for labels and taps
    path.stops.forEach((st, i) => {
      const lab = project(st.x, LABEL_Y, st.z)
      const pad = project(st.x, PAD_H + 0.4, st.z)
      const edge = project(st.x + Math.cos(rest.yaw) * PAD_R, PAD_H + 0.4, st.z - Math.sin(rest.yaw) * PAD_R)
      const s = screen[i]
      s.x = lab.x; s.y = lab.y; s.cx = pad.x; s.cy = pad.y
      s.r = Math.hypot(edge.x - pad.x, edge.y - pad.y)
    })
  }

  return {
    root,
    fog: atm.fog,
    get time() {
      return time
    },
    path,
    screen,
    flight,
    resize,
    update,
    setPointer(nx, ny) {
      ptrTX = clamp(nx, -1, 1)
      ptrTY = clamp(ny, -1, 1)
    },
    pick(x, y) {
      let best: string | null = null
      let bestScore = Infinity
      for (const s of screen) {
        const d = Math.hypot(x - s.cx, y - s.cy)
        // a finger is bigger than a pad: never less than 34 px around the centre
        const reach = Math.max(s.r * 1.25, 34)
        if (d > reach) continue
        if (d / reach < bestScore) {
          best = s.id
          bestScore = d / reach
        }
      }
      return best
    },
    arrive(isSoft) {
      flightLen = reduced ? 0.4 : isSoft ? 1.5 : 2.6
      flight.mode = 'arrive'
      flight.k = 0
    },
    leave(done) {
      flightLen = reduced ? 0.4 : 1.5
      flight.mode = 'leave'
      flight.k = 0
      leaveDone = done
    },
    placeHero(s) {
      heroS = s
      heroV = 0
      const tn = path.tangent(s)
      heading = Math.atan2(-tn.z, tn.x)
    },
    setHero(s, v) {
      heroS = s
      heroV = v
    },
    setStop(i, state, lock, selected) {
      pads[i].set(state, lock, selected)
    },
    snapStops() {
      pads.forEach((p) => p.snap())
    },
    setLane(done, reach, pulse) {
      laneDone = done
      laneReach = reach
      lanePulse = pulse
    },
    burst(i, kind) {
      const st = path.stops[i]
      if (kind === 'star') emit(st.x, PAD_H + 1.6, st.z, 22, 3.2, 4.2, [2.2, 1.7, 0.4], 0.5, 1.1)
      else {
        emit(st.x, PAD_H + 0.8, st.z, 70, 5.5, 6.5, [0.5, 2.0, 1.7], 0.55, 1.5)
        emit(st.x, PAD_H + 1.4, st.z, 30, 3.2, 5, [2.2, 1.5, 0.5], 0.45, 1.3)
      }
    },
  }
}
