import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createPost, disposeTree } from '../look'
import type { ChapterId } from '../data/chapters'
import { veil } from '../lib/veil'
import { createMapWorld, type ScreenSlot } from './scene'

export interface MapStageApi {
  /** highlight a planet from outside the canvas (a label under the pointer) */
  setHover(id: ChapterId | null): void
  /** fly the camera down onto a planet; `done` is called when the planet fills the screen */
  dive(id: ChapterId, done: () => void): void
}

interface StageProps {
  /** phones: lighter scene and cheaper bloom, decided once when the screen opens */
  small: boolean
  reduced: boolean
  /** coming back from a planet view: start down on that planet and pull out to the map */
  arriveFrom?: ChapterId
  /** a tap or click landed on a planet */
  onPick(id: ChapterId): void
  /** the pointer moved on or off a planet (mouse only) */
  onHover(id: ChapterId | null): void
  /** after every frame, with the planets' screen positions, so the labels can follow */
  onFrame(screen: readonly ScreenSlot[]): void
  apiRef: React.MutableRefObject<MapStageApi | null>
}

/** The 3D canvas of the universe map. It owns no app state: it draws, and reports taps and positions. */
export function MapStage(props: StageProps) {
  return (
    <Canvas
      // phones: a lower ceiling on the pixel ratio keeps the fill cost (and the battery) down
      dpr={props.small ? [1, 1.5] : [1, 2]}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: 26, near: 1, far: 700, position: [0, 0, 60] }}
      style={{ position: 'absolute', inset: 0, touchAction: 'none' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
      }}
    >
      <World {...props} />
    </Canvas>
  )
}

const smooth = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

function World({ small, reduced, arriveFrom, onPick, onHover, onFrame, apiRef }: StageProps) {
  const { gl, scene, camera, size } = useThree()
  const dpr = useThree((s) => s.viewport.dpr)
  const world = useMemo(() => createMapWorld({ small, reduced, arriveFrom }, camera as THREE.PerspectiveCamera), [camera, small, reduced, arriveFrom])
  const post = useMemo(() => createPost(gl, scene, camera, { small }), [gl, scene, camera, small])
  // the handlers change every render of the screen; the listeners below must not
  const cb = useRef({ onPick, onHover, onFrame })
  cb.current = { onPick, onHover, onFrame }

  useEffect(() => {
    scene.add(world.root)
    scene.fog = world.fog
    apiRef.current = { setHover: (id) => world.setHover(id), dive: (id, done) => world.dive(id, done) }
    return () => {
      apiRef.current = null
      scene.remove(world.root)
      scene.fog = null
      disposeTree(world.root)
    }
  }, [scene, world, apiRef])
  useEffect(() => () => post.dispose(), [post])

  useEffect(() => {
    world.resize(size.width, size.height, dpr)
    post.setSize(size.width, size.height, dpr)
  }, [world, post, size.width, size.height, dpr])

  // taps and hover are resolved against the planets' screen positions, not by raycasting
  useEffect(() => {
    const el = gl.domElement
    let down: { x: number; y: number } | null = null
    let hovered: ChapterId | null = null
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }
    }
    const onDown = (e: PointerEvent) => {
      const p = at(e)
      down = { x: p.x, y: p.y }
    }
    const onUp = (e: PointerEvent) => {
      const p = at(e)
      // a drag is not a tap
      if (down && Math.hypot(p.x - down.x, p.y - down.y) < 12) {
        const id = world.pick(p.x, p.y)
        if (id) cb.current.onPick(id)
      }
      down = null
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const p = at(e)
      world.setPointer((p.x / p.w) * 2 - 1, -((p.y / p.h) * 2 - 1))
      const id = world.pick(p.x, p.y)
      el.style.cursor = id ? 'pointer' : ''
      if (id !== hovered) {
        hovered = id
        world.setHover(id)
        cb.current.onHover(id)
      }
    }
    const onLeave = () => {
      world.setPointer(0, 0)
      el.style.cursor = ''
      if (hovered) {
        hovered = null
        world.setHover(null)
        cb.current.onHover(null)
      }
    }
    el.addEventListener('pointerdown', onDown)
    el.addEventListener('pointerup', onUp)
    el.addEventListener('pointermove', onMove)
    el.addEventListener('pointerleave', onLeave)
    return () => {
      el.removeEventListener('pointerdown', onDown)
      el.removeEventListener('pointerup', onUp)
      el.removeEventListener('pointermove', onMove)
      el.removeEventListener('pointerleave', onLeave)
    }
  }, [gl, world])

  const veilCleared = useRef(false)
  useFrame((_, delta) => {
    world.update(delta)
    // the veil follows the flight: it rises as the camera nears the planet, and clears as it pulls back out
    const f = world.flight
    if (f.mode === 'dive') veil.set(smooth(0.6, 1, f.k), { tone: 'haze' })
    else if (f.mode === 'arrive') veil.set(1 - smooth(0, 0.55, f.k), { tone: 'haze' })
    else if (veil.level > 0 && !veilCleared.current) {
      veilCleared.current = true
      veil.set(0)
    }
    post.setTime(world.time)
    post.render()
    cb.current.onFrame(world.screen)
  }, 1)

  // expose the world to scripted checks, like the missions do with ?debug
  useEffect(() => {
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __map?: unknown }).__map = { world, info: gl.info }
    return () => void delete (window as unknown as { __map?: unknown }).__map
  }, [world, gl])
  return null
}
