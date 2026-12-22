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
  const world = useMemo(() => createMatter2World({ small, reduced }, camera as THREE.PerspectiveCamera, { follow: game.follow, forge: game.forge, drive: game.drive, frame: game.frame, view: game.view }), [camera, game, small, reduced])
  const post = useMemo(() => createPost(gl, scene, camera, { small, ...PALETTE.post }), [gl, scene, camera, small])

  useEffect(() => {
    scene.add(world.root)
    scene.fog = world.fog
    game.stats.objects = world.objects
    game.project = world.project
    game.cast = world.cast
    game.toCamera = world.toCamera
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

  // Looking, flying and tapping share the canvas. A drag with a mouse, or on the right half of a touch screen, turns the view;
  // on the left half of a touch screen it is the joystick. A press that barely moves and lets go quickly is a tap, never a drag
  // (the view does not turn until the pointer has moved past TAP_MOVE): it sends Tardi to whatever is under it.
  // The wheel brings the camera closer or sends it back. The intro takes no input but a tap, which skips the 3 s version.
  useEffect(() => {
    const el = gl.domElement
    interface Press {
      role: 'look' | 'stick'
      sx: number
      sy: number
      lx: number
      ly: number
      st: number
      moved: number
      /** the drag has started: it moved past the tap's reach */
      drag: boolean
    }
    const presses = new Map<number, Press>()
    const taken = (role: Press['role']) => [...presses.values()].some((p) => p.role === role)
    const pos = (e: PointerEvent): [number, number] => {
      const r = el.getBoundingClientRect()
      return [e.clientX - r.left, e.clientY - r.top]
    }
    const wheel = (e: WheelEvent) => {
      if (!game.drive.intro.done) return
      e.preventDefault()
      game.follow.zoom(e.deltaY)
    }
    const down = (e: PointerEvent) => {
      if (!game.drive.intro.done) {
        if (game.drive.intro.mode === 'short') game.skipIntro()
        return
      }
      if (presses.has(e.pointerId) || (e.pointerType === 'mouse' && e.button !== 0)) return
      const [x, y] = pos(e)
      const role: Press['role'] = e.pointerType === 'touch' && x < el.clientWidth / 2 ? 'stick' : 'look'
      // one finger for each job: a second finger on the same half is ignored
      if (taken(role) || (e.pointerType === 'mouse' && presses.size)) return
      presses.set(e.pointerId, { role, sx: x, sy: y, lx: x, ly: y, st: e.timeStamp, moved: 0, drag: false })
      try {
        el.setPointerCapture(e.pointerId)
      } catch {
        /* a synthetic event has no active pointer to capture; the drag still works while it stays over the canvas */
      }
      if (role === 'look') el.style.cursor = 'grabbing'
    }
    const move = (e: PointerEvent) => {
      const p = presses.get(e.pointerId)
      if (!p) return
      const [x, y] = pos(e)
      p.moved = Math.max(p.moved, Math.hypot(x - p.sx, y - p.sy))
      if (!p.drag) {
        if (p.moved < TAP_MOVE) return
        // the drag starts here: from this point on, not from where the finger came down, so the view does not jump
        p.drag = true
        p.lx = x
        p.ly = y
        if (p.role === 'look') game.follow.begin()
        else game.stickStart(p.sx, p.sy)
      }
      if (p.role === 'look') game.follow.drag(x - p.lx, y - p.ly, el.clientHeight)
      else game.stickMove(x, y)
      p.lx = x
      p.ly = y
    }
    const up = (e: PointerEvent) => {
      const p = presses.get(e.pointerId)
      if (!p) return
      presses.delete(e.pointerId)
      if (p.role === 'look') {
        el.style.cursor = 'grab'
        if (p.drag) game.follow.end()
      } else if (p.drag) game.stickEnd()
      if (e.type === 'pointerup' && !p.drag && p.moved < TAP_MOVE && e.timeStamp - p.st < TAP_MS) {
        const [x, y] = pos(e)
        game.tap(x, y)
      }
    }
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      if ([...presses.values()].some((p) => p.role === 'look' && p.drag)) game.follow.end()
      game.stickEnd()
    }
  }, [gl, game])

  const ready = useRef(false)
  useFrame((_, delta) => {
    // a long frame (tab in the background) must not fling the camera
    const rdt = Math.min(0.05, delta)
    game.update(rdt)
    world.update(rdt)
    post.setTime(world.time)
    post.setBloom(...world.fx.bloom)
    post.setGrade(...world.fx.grade)
    post.setRipple(...world.fx.ripple)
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
