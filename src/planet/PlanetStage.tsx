import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createPost, disposeTree } from '../look'
import type { ChapterInfo } from '../data/chapters'
import type { Save } from '../lib/save'
import { veil } from '../lib/veil'
import { PlanetController, type Sfx } from './controller'
import type { Reward } from './reward'
import { createPlanetWorld, type PlanetWorld, type StopScreen } from './scene'

export interface PlanetStageApi {
  /** fly up and away; `done` is called when the camera has gone */
  leave(done: () => void): void
}

interface StageProps {
  chapter: ChapterInfo
  save: Save
  /** phones: lighter scene and cheaper bloom, decided once when the screen opens */
  small: boolean
  reduced: boolean
  /** a reward to replay, if the player has just finished a mission */
  reward: Reward | null
  /** arrive gently (not from the universe map's dive) */
  soft: boolean
  sfx: Sfx
  /** the controller exists; the overlay can start reading it */
  onReady(controller: PlanetController): void
  /** after every frame, with the stops' screen positions, so the labels can follow */
  onFrame(screen: readonly StopScreen[]): void
  apiRef: React.MutableRefObject<PlanetStageApi | null>
}

/** The 3D canvas of a planet view. It owns no app state: it steps the controller, draws, and reports positions. */
export function PlanetStage(props: StageProps) {
  return (
    <Canvas
      dpr={props.small ? [1, 1.5] : [1, 2]}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: 36, near: 0.5, far: 600, position: [0, 30, 40] }}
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

function World({ chapter, save, small, reduced, reward, soft, sfx, onReady, onFrame, apiRef }: StageProps) {
  const { gl, scene, camera, size } = useThree()
  const dpr = useThree((s) => s.viewport.dpr)
  const world = useMemo<PlanetWorld>(() => createPlanetWorld({ small, reduced }, camera as THREE.PerspectiveCamera, chapter), [camera, chapter, small, reduced])
  const post = useMemo(() => createPost(gl, scene, camera, { small }), [gl, scene, camera, small])
  const controller = useMemo(() => new PlanetController(chapter, world, save, reward, sfx), [chapter, world, save, reward, sfx])
  const cb = useRef({ onReady, onFrame })
  cb.current = { onReady, onFrame }

  useEffect(() => {
    scene.add(world.root)
    scene.fog = world.fog
    world.arrive(soft)
    apiRef.current = { leave: (done) => world.leave(done) }
    cb.current.onReady(controller)
    return () => {
      apiRef.current = null
      scene.remove(world.root)
      scene.fog = null
      disposeTree(world.root)
    }
  }, [scene, world, controller, soft, apiRef])
  useEffect(() => () => post.dispose(), [post])

  useEffect(() => {
    world.resize(size.width, size.height, dpr)
    post.setSize(size.width, size.height, dpr)
  }, [world, post, size.width, size.height, dpr])

  // a tap resolves against the pads' screen positions, not by raycasting; the pointer also nudges the camera
  useEffect(() => {
    const el = gl.domElement
    let down: { x: number; y: number } | null = null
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
      if (down && Math.hypot(p.x - down.x, p.y - down.y) < 12) {
        const id = world.pick(p.x, p.y)
        if (id) controller.select(id)
        else if (controller.rewarding) controller.finishReward()
      }
      down = null
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const p = at(e)
      world.setPointer((p.x / p.w) * 2 - 1, -((p.y / p.h) * 2 - 1))
      el.style.cursor = world.pick(p.x, p.y) ? 'pointer' : ''
    }
    const onLeave = () => {
      world.setPointer(0, 0)
      el.style.cursor = ''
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
  }, [gl, world, controller])

  const veilDone = useRef(false)
  useFrame((_, delta) => {
    controller.update(Math.min(delta, 0.05))
    world.update(delta)
    // the veil follows the camera: it clears as the camera comes down, and rises as it goes back up
    const f = world.flight
    if (f.mode === 'arrive') veil.set(1 - smooth(0, soft ? 0.7 : 0.55, f.k))
    else if (f.mode === 'leave') veil.set(smooth(0.4, 1, f.k), { tone: 'haze' })
    else if (!veilDone.current) {
      veilDone.current = true
      veil.set(0)
    }
    post.setTime(world.time)
    post.render()
    cb.current.onFrame(world.screen)
  }, 1)

  // expose the world to scripted checks, like the map and the missions do with ?debug
  useEffect(() => {
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __planet?: unknown }).__planet = { world, controller, info: gl.info, gl, scene, camera }
    return () => void delete (window as unknown as { __planet?: unknown }).__planet
  }, [world, controller, gl, scene, camera])
  return null
}
