import * as THREE from 'three'
import { Look, addAtmosphere, addBokeh, addDust, addForegroundMotes, clamp, lin, type AtmosphereTheme } from '../look'
import { CHAPTERS, type ChapterId } from '../data/chapters'
import { FOV, layoutFor, type MapLayout } from './layout'
import { createPlanet, type Planet } from './planets'
import { addAuras, addRoute, addStars, createNebula } from './space'

/** Deep space: near-black violet and blue, with a cool glow in the corner the light comes from. */
const THEME: AtmosphereTheme = {
  fogColor: lin(0.006, 0.008, 0.024),
  fogDensity: 0.012,
  sky: { top: lin(0.002, 0.003, 0.012), mid: lin(0.005, 0.006, 0.02), bottom: lin(0.002, 0.003, 0.009), glow: lin(0.02, 0.02, 0.06) },
  hemisphere: { sky: lin(0.2, 0.25, 0.5), ground: lin(0.01, 0.01, 0.02), intensity: 0.3 },
  sun: { color: lin(0.9, 0.9, 1.0), intensity: 1.2, position: [-12, 20, 24] },
}

/** A planet on screen, in CSS pixels: the label and the tap target follow it. */
export interface ScreenSlot {
  id: ChapterId
  x: number
  y: number
  /** radius */
  r: number
}

/** The camera's flight between the map and a planet. `dive` falls onto a planet; `arrive` pulls back out of one. */
export interface MapFlight {
  mode: 'idle' | 'dive' | 'arrive'
  /** 0..1 through the flight */
  k: number
}

export interface MapWorld {
  root: THREE.Group
  fog: THREE.FogExp2
  readonly time: number
  readonly flight: MapFlight
  /** Fly the camera down onto a planet; `done` is called once, when the planet fills the screen. */
  dive(id: ChapterId, done: () => void): void
  /** Start already down on a planet and pull back out to the map (coming back from the planet view). */
  arrive(id: ChapterId): void
  /** one per chapter, in chapter order; refreshed every frame */
  readonly screen: readonly ScreenSlot[]
  resize(width: number, height: number, dpr: number): void
  update(dt: number): void
  /** pointer position, -1..1 on both axes, for a slight parallax; null when the pointer is away */
  setPointer(nx: number, ny: number): void
  setHover(id: ChapterId | null): void
  /** the chapter under a point (CSS pixels), with a forgiving radius for fingers */
  pick(x: number, y: number): ChapterId | null
}

/** Builds the universe map from the shared look. The camera only drifts: planets spin, nothing else moves them. */
export function createMapWorld(opts: { small: boolean; reduced: boolean; arriveFrom?: ChapterId }, camera: THREE.PerspectiveCamera): MapWorld {
  const look = new Look({ ...opts, tint: lin(0.35, 0.3, 1.1) })
  const { reduced, u: U } = look
  const root = new THREE.Group()
  const atm = addAtmosphere(look, root, THEME)

  // The first layout is a placeholder; `resize` re-places the planets before anything is drawn.
  let layout: MapLayout = layoutFor(1.6, 800)
  const sphere = new THREE.SphereGeometry(1, opts.small ? 48 : 72, opts.small ? 32 : 48)

  const nebula = createNebula(look, CHAPTERS)
  root.add(nebula.mesh)
  addStars(look, root)

  // depth layers: the look's dust, bokeh and foreground motes. The dust box is centred on the map.
  const dust = new THREE.Group()
  dust.position.y = -11
  root.add(dust)
  addDust(look, dust, { x: [-34, 34], y: [-4, 26], z: [-30, 12] })
  addBokeh(look, root, { x: [-44, 44], y: [-24, 24], z: [-70, -14] }, CHAPTERS.map((c) => new THREE.Color(c.color)))
  const fgMotes = addForegroundMotes(look, root)

  // planets are built once at unit size; `place` fits them to the current layout
  const planets: Planet[] = CHAPTERS.map((c) => createPlanet(look, c, sphere))
  const planetRoot = new THREE.Group()
  planets.forEach((p) => planetRoot.add(p.group))
  root.add(planetRoot)
  const auras = addAuras(look, root, CHAPTERS)
  const route = addRoute(look, root, CHAPTERS)

  const screen: ScreenSlot[] = CHAPTERS.map((c) => ({ id: c.id, x: 0, y: 0, r: 0 }))
  const tn = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  const v3 = new THREE.Vector3()
  let w = 1, h = 1, time = 0
  let ptrX = 0, ptrY = 0, ptrTX = 0, ptrTY = 0
  let hoverId: ChapterId | null = null
  const rest = new THREE.Vector2()
  const centres = CHAPTERS.map(() => new THREE.Vector2())

  // the flight between the map and a planet
  const flight: MapFlight = { mode: 'idle', k: 0 }
  let flightId: ChapterId = 'matter'
  let flightDone: (() => void) | null = null
  const FLIGHT_S = reduced ? 0.4 : 2.1
  /** how close the camera ends up to a planet's centre, in planet radii: close enough that the surface fills the view */
  const END_DIST = 1.45
  const endPos = new THREE.Vector3()
  const restPos = new THREE.Vector3()
  const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2)
  if (opts.arriveFrom) {
    flight.mode = 'arrive'
    flightId = opts.arriveFrom
  }

  function resize(width: number, height: number, dpr: number) {
    w = width
    h = height
    camera.fov = FOV
    camera.aspect = width / height
    camera.far = 700
    camera.updateProjectionMatrix()
    const next = layoutFor(width / height, height)
    layout = next
    planets.forEach((p, i) => p.place(layout.placed[i]))
    auras.place(layout.placed)
    route.place(layout.placed)
    U.uScale.value = (height * dpr) / (2 * tn)
    atm.setFogScale(layout.dist)
    nebula.setAspect(width / height)
    // where each planet sits on the screen at rest, in view heights from the centre, for the nebula tint
    layout.placed.forEach((p, i) => {
      const k = layout.dist / (layout.dist - p.z)
      centres[i].set(((p.x - layout.cx) * k) / layout.viewH, ((p.y - layout.cy) * k) / layout.viewH)
    })
    nebula.setPlanets(centres)
    rest.set(layout.cx, layout.cy)
  }

  function update(dtRaw: number) {
    const dt = Math.min(dtRaw, 0.05)
    time += dt * (reduced ? 0.4 : 1)
    U.uTime.value = time
    ptrX += (ptrTX - ptrX) * Math.min(1, dt * 2.5)
    ptrY += (ptrTY - ptrY) * Math.min(1, dt * 2.5)
    const sway = reduced ? 0 : 1
    let ox = ptrX * 1.3 * sway + Math.sin(time * 0.11) * 0.5 * sway
    let oy = ptrY * 0.8 * sway + Math.sin(time * 0.14 + 1) * 0.3 * sway
    restPos.set(rest.x + ox, rest.y + oy, layout.dist)
    if (flight.mode === 'idle') camera.position.copy(restPos)
    else {
      flight.k = Math.min(1, flight.k + dt / FLIGHT_S)
      const e = ease(flight.mode === 'dive' ? flight.k : 1 - flight.k) // 0 at rest, 1 down on the planet
      const pl = planets[CHAPTERS.findIndex((c) => c.id === flightId)]
      endPos.set(pl.group.position.x, pl.group.position.y, pl.group.position.z + pl.radius * END_DIST)
      camera.position.lerpVectors(restPos, endPos, e)
      ox = camera.position.x - rest.x
      oy = camera.position.y - rest.y
      if (flight.k >= 1) {
        if (flight.mode === 'arrive') flight.mode = 'idle'
        else {
          const d = flightDone
          flightDone = null
          d?.()
        }
      }
    }
    camera.updateMatrixWorld()
    nebula.setDrift(ox / layout.viewH, oy / layout.viewH)
    fgMotes.update(camera, dt)
    for (const p of planets) p.update(time, dt)

    // screen positions for labels and taps
    planets.forEach((p, i) => {
      const g = p.group.position
      v3.set(g.x, g.y, g.z).project(camera)
      const dz = camera.position.z - g.z
      const pxPerUnit = h / 2 / (tn * dz)
      const s = screen[i]
      s.x = (v3.x * 0.5 + 0.5) * w
      s.y = (-v3.y * 0.5 + 0.5) * h
      s.r = p.radius * pxPerUnit
    })
  }

  return {
    root,
    fog: atm.fog,
    get time() {
      return time
    },
    flight,
    dive(id, done) {
      if (flight.mode !== 'idle') return
      flightId = id
      flightDone = done
      flight.mode = 'dive'
      flight.k = 0
    },
    arrive(id) {
      flightId = id
      flight.mode = 'arrive'
      flight.k = 0
    },
    screen,
    resize,
    update,
    setPointer(nx, ny) {
      ptrTX = clamp(nx, -1, 1)
      ptrTY = clamp(ny, -1, 1)
    },
    setHover(id) {
      if (id === hoverId) return
      hoverId = id
      planets.forEach((p) => p.setHover(p.id === id ? 1 : 0))
    },
    pick(x, y) {
      if (flight.mode !== 'idle') return null
      let best: ChapterId | null = null
      let bestScore = Infinity
      for (const s of screen) {
        const d = Math.hypot(x - s.x, y - s.y)
        // a finger is bigger than a planet: never less than 30 px around the centre
        const reach = Math.max(s.r * 1.25, 30)
        if (d > reach) continue
        const score = d / reach
        if (score < bestScore) {
          best = s.id
          bestScore = score
        }
      }
      return best
    },
  }
}
