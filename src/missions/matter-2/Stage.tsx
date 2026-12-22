import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createPost, disposeTree } from '../../look'
import { PALETTE } from './palette'
import type { Matter2Game } from './game'
import { createMatter2World, FOV } from './scene'

/** a press that moves less than this many pixels and lasts less than this many milliseconds is a tap */
const TAP_MOVE = 10
const TAP_MS = 450

interface StageProps {
  game: Matter2Game
  /** phones: a lighter scene, pixel ratio 1.5 at most, bloom at half resolution; decided once when the screen opens */
  small: boolean
  reduced: boolean
  /** the first frame has been drawn */
  onReady(): void
}

/** The 3D canvas. It owns no game state: each frame it steps the game, then draws the world through the post chain. */
export function Stage(props: StageProps) {
  return (
    <Canvas
      dpr={[1, props.small ? 1.5 : 2]}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: FOV, near: 0.3, far: 1200 }}
      style={{ position: 'fixed', inset: 0, touchAction: 'none', cursor: 'grab' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1
        // a shader that fails to compile draws nothing; count them so a scripted check can see it
        gl.debug.onShaderError = () => void props.game.stats.shaderErrors++
        // the composer renders several passes per frame; count them all, and reset by hand
        gl.info.autoReset = false
      }}
    >
      <World {...props} />
    </Canvas>
  )
}

function World({ game, small, reduced, onReady }: StageProps) {
  const { gl, scene, camera, size } = useThree()
  const dpr = useThree((s) => s.viewport.dpr)
  const world = useMemo(() => createMatter2World({ small, reduced }, camera as THREE.PerspectiveCamera, game.orbit, game.forge), [camera, game, small, reduced])
  const post = useMemo(() => createPost(gl, scene, camera, { small, ...PALETTE.post }), [gl, scene, camera, small])

  useEffect(() => {
    scene.add(world.root)
    scene.fog = world.fog
    game.stats.objects = world.objects
    game.project = world.project
    return () => {
      scene.remove(world.root)
      scene.fog = null
      world.dispose()
      disposeTree(world.root)
    }
  }, [scene, world, game])
  useEffect(() => () => post.dispose(), [post])

  useEffect(() => {
    world.resize(size.width, size.height, dpr)
    post.setSize(size.width, size.height, dpr)
    game.stats.dpr = dpr
  }, [world, post, game, size.width, size.height, dpr])

  // drag, on a mouse or a finger, orbits the camera. One pointer at a time; a second finger is ignored.
  // A press that barely moves and lets go quickly is a tap, not a drag: it sends Tardi to whatever is under it.
  useEffect(() => {
    const el = gl.domElement
    let id = -1, lx = 0, ly = 0, lt = 0, sx = 0, sy = 0, st = 0, moved = 0
    const down = (e: PointerEvent) => {
      if (id !== -1 || (e.pointerType === 'mouse' && e.button !== 0)) return
      id = e.pointerId
      lx = sx = e.clientX
      ly = sy = e.clientY
      lt = st = e.timeStamp
      moved = 0
      try {
        el.setPointerCapture(id)
      } catch {
        /* a synthetic event has no active pointer to capture; the drag still works while it stays over the canvas */
      }
      el.style.cursor = 'grabbing'
      game.orbit.begin()
    }
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      moved = Math.max(moved, Math.hypot(e.clientX - sx, e.clientY - sy))
      game.orbit.drag(e.clientX - lx, e.clientY - ly, (e.timeStamp - lt) / 1000, el.clientHeight)
      lx = e.clientX
      ly = e.clientY
      lt = e.timeStamp
    }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = -1
      el.style.cursor = 'grab'
      game.orbit.end()
      if (e.type === 'pointerup' && moved < TAP_MOVE && e.timeStamp - st < TAP_MS) {
        const r = el.getBoundingClientRect()
        game.tap(e.clientX - r.left, e.clientY - r.top)
      }
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      if (id !== -1) game.orbit.end()
    }
  }, [gl, game])

  const ready = useRef(false)
  useFrame((_, delta) => {
    // a long frame (tab in the background) must not fling the camera
    const rdt = Math.min(0.05, delta)
    game.update(rdt)
    world.update(rdt)
    post.setTime(world.time)
    gl.info.reset()
    post.render()
    game.afterDraw()
    game.stats.calls = gl.info.render.calls
    if (!ready.current) {
      ready.current = true
      onReady()
    }
  }, 1)
  return null
}
