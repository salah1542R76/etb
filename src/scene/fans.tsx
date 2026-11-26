import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { diffuserMaterial, shell, shellDeep } from './materials'
import type { V3 } from './layout'
import { cylinder, fanBlade, fanFrame, torus } from './shapes'

/** Ventilateur, axe z. L'anneau s'éclaire si la pièce est lumineuse. */
export function Fan({ size = 1.2, depth = 0.25, white, rgb, speed = 7, ...props }: { size?: number; depth?: number; white: boolean; rgb: boolean; speed?: number; position?: V3; rotation?: V3 }) {
  const rotor = useRef<Group>(null)
  useFrame((_, dt) => {
    if (rotor.current) rotor.current.rotation.z -= Math.min(dt, 0.05) * speed
  })
  return (
    <group {...props}>
      <mesh geometry={fanFrame(size, depth)} material={shell(white)} castShadow receiveShadow />
      <mesh geometry={torus(size * 0.465, size * 0.018)} material={rgb ? diffuserMaterial : shellDeep(white)} position={[0, 0, depth / 2 - 0.02]} />
      <mesh geometry={torus(size * 0.465, size * 0.018)} material={rgb ? diffuserMaterial : shellDeep(white)} position={[0, 0, -depth / 2 + 0.02]} />
      <group ref={rotor} userData={{ live: true }}>
        <mesh geometry={fanBlade(size * 0.47)} material={rgb ? diffuserMaterial : bladeMaterial(white)} castShadow />
        <mesh geometry={cylinder(size * 0.16, size * 0.16, depth * 0.62, 32)} rotation={[Math.PI / 2, 0, 0]} material={shell(white)} />
      </group>
    </group>
  )
}

const bladeMaterial = (white: boolean) => {
  const m = shellDeep(white)
  m.side = 2
  return m
}
diffuserMaterial.side = 2
