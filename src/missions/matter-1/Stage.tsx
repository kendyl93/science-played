import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { createPost, disposeTree } from '../../look'
import type { Matter1Game } from './game'
import { createMatter1World } from './scene'

interface StageProps {
  game: Matter1Game
  /** phones: lighter scene and cheaper bloom, decided once when the screen opens */
  small: boolean
  reduced: boolean
  /** the first frame has been drawn */
  onReady(): void
}

/** The 3D canvas. It owns no game state: each frame it steps the game, draws the world, then the overlays. */
export function Stage(props: StageProps) {
  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: 34, near: 0.5, far: 400 }}
      style={{ position: 'fixed', inset: 0, touchAction: 'none' }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
      }}
    >
      <World {...props} />
    </Canvas>
  )
}

function World({ game, small, reduced, onReady }: StageProps) {
  const { gl, scene, camera, size } = useThree()
  const dpr = useThree((s) => s.viewport.dpr)
  const world = useMemo(() => createMatter1World({ small, reduced }, camera as THREE.PerspectiveCamera, game.sim), [camera, game, small, reduced])
  const post = useMemo(() => createPost(gl, scene, camera, { small }), [gl, scene, camera, small])

  useEffect(() => {
    scene.add(world.root)
    scene.fog = world.fog
    game.project = world.project
    return () => {
      scene.remove(world.root)
      scene.fog = null
      disposeTree(world.root)
    }
  }, [scene, world, game])
  useEffect(() => () => post.dispose(), [post])

  useEffect(() => {
    world.resize(size.width, size.height, dpr)
    post.setSize(size.width, size.height, dpr)
  }, [world, post, size.width, size.height, dpr])

  const ready = useRef(false)
  useFrame((_, delta) => {
    // a long frame (tab in the background) must not fling the physics
    const rdt = Math.min(0.05, delta)
    const { dt, x } = game.update(rdt)
    world.update(game.sim, dt, x, rdt)
    post.setTime(world.time)
    game.afterDraw(rdt, dt, x)
    world.tint(game.mood, dt)
    post.render()
    if (!ready.current) {
      ready.current = true
      onReady()
    }
  }, 1)
  return null
}
