import { Canvas } from '@react-three/fiber'
import { Link } from 'react-router-dom'

// Placeholder: the universe map arrives in build step 4.
export function MapScreen() {
  return (
    <div className="screen">
      <Canvas camera={{ position: [0, 0, 5], fov: 50 }}>
        <color attach="background" args={['#050b14']} />
        <ambientLight intensity={0.6} />
        <pointLight position={[3, 3, 4]} intensity={40} />
        <mesh>
          <sphereGeometry args={[1, 48, 32]} />
          <meshStandardMaterial color="#2fb8a6" roughness={0.6} />
        </mesh>
      </Canvas>
      <div className="overlay">
        <h1>Science, Played</h1>
        <p>Map placeholder</p>
        <Link to="/matter/1">Matter · mission 1</Link>
      </div>
    </div>
  )
}
