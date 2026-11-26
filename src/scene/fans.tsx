import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { diffuserMaterial, shell, shellDeep } from './materials'
import type { V3 } from './layout'
import { fanBlade, fanFrame, lathe, roundedBox, torus } from './shapes'

/** Ventilateur, axe z. L'anneau s'éclaire si la pièce est lumineuse. */
export function Fan({ size = 1.2, depth = 0.25, white, rgb, speed = 7, ...props }: { size?: number; depth?: number; white: boolean; rgb: boolean; speed?: number; position?: V3; rotation?: V3 }) {
  const rotor = useRef<Group>(null)
  useFrame((_, dt) => {
    if (rotor.current) rotor.current.rotation.z -= Math.min(dt, 0.05) * speed
  })
  // Moteur fixe tenu par quatre bras, au dos, là où les pales ne passent pas.
  const back = -depth / 2 + 0.006
  const arms = depth / 2 - 0.012 > size * 0.085
  return (
    <group {...props}>
      <mesh geometry={fanFrame(size, depth)} material={shell(white)} castShadow receiveShadow />
      <mesh geometry={torus(size * 0.465, size * 0.018)} material={rgb ? diffuserMaterial : shellDeep(white)} position={[0, 0, depth / 2 - 0.02]} />
      <mesh geometry={torus(size * 0.465, size * 0.018)} material={rgb ? diffuserMaterial : shellDeep(white)} position={[0, 0, -depth / 2 + 0.02]} />
      {arms &&
        [0, 1, 2, 3].map((i) => {
          const a = Math.PI / 4 + (i * Math.PI) / 2
          return <mesh key={i} geometry={roundedBox(size * 0.035, size * 0.31, 0.012, 0.005, 1)} position={[Math.cos(a) * size * 0.31, Math.sin(a) * size * 0.31, back]} rotation={[0, 0, a - Math.PI / 2]} material={shellDeep(white)} />
        })}
      {arms && <mesh geometry={lathe(hubProfile(size * 0.17, 0.012), 32)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, back]} material={shellDeep(white)} />}
      <group ref={rotor} userData={{ live: true }}>
        <mesh geometry={fanBlade(size * 0.47)} material={rgb ? diffuserMaterial : bladeMaterial(white)} castShadow />
        <mesh geometry={lathe(hubProfile(size * 0.16, depth * 0.62), 32)} rotation={[Math.PI / 2, 0, 0]} material={shell(white)} />
      </group>
    </group>
  )
}

/** Moyeu tourné, arêtes chanfreinées : il accroche la lumière sur son pourtour. */
const hubProfile = (r: number, h: number): [number, number][] => {
  const c = Math.min(r * 0.18, h * 0.3)
  return [
    [0, -h / 2],
    [r - c, -h / 2],
    [r, -h / 2 + c],
    [r, h / 2 - c],
    [r - c, h / 2],
    [0, h / 2],
  ]
}

const bladeMaterial = (white: boolean) => {
  const m = shellDeep(white)
  m.side = 2
  return m
}
diffuserMaterial.side = 2
