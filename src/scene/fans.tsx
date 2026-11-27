import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { LITE, useBuilt } from './detail'
import { diffuserMaterial, rubber, shell, shellDeep, shellSoft } from './materials'
import type { V3 } from './layout'
import { box, fanFrame, fanRotor, hubProfile, lathe, roundedBox, torus } from './shapes'

/**
 * Ventilateur, axe z. L'anneau s'éclaire si la pièce est lumineuse.
 * `blades` : 7 pour un ventilateur de boîtier, 9 ou plus sur une carte graphique.
 * `bare` : sans cadre carré, comme sur une carte graphique où le capot tient le moteur.
 */
export function Fan({
  size = 1.2,
  depth = 0.25,
  white,
  rgb,
  speed = 7,
  blades = 7,
  bare = false,
  ...props
}: {
  size?: number
  depth?: number
  white: boolean
  rgb: boolean
  speed?: number
  blades?: number
  bare?: boolean
  position?: V3
  rotation?: V3
}) {
  const rotor = useRef<Group>(null)
  useFrame((_, dt) => {
    if (rotor.current) rotor.current.rotation.z -= Math.min(dt, 0.05) * speed
  })
  // Moteur fixe tenu par quatre bras, au dos, là où les pales ne passent pas.
  const back = -depth / 2 + 0.006
  const arms = depth / 2 - 0.012 > size * 0.085
  // Patins anti-vibration dans les coins des cadres épais (ventilateurs de boîtier et de radiateur).
  const pads = useBuilt(
    (kit) => {
      if (LITE || bare || depth < 0.2) return
      const c = size * 0.41
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)
        for (const z of [-1, 1]) kit.add(box(size * 0.13, size * 0.13, 0.012), white ? shellSoft(true) : rubber, [x * c, y * c, z * (depth / 2 + 0.004)])
    },
    [size, depth, bare, white],
  )
  return (
    <group {...props}>
      {!bare && <mesh geometry={fanFrame(size, depth)} material={shell(white)} castShadow receiveShadow />}
      <mesh geometry={torus(size * 0.465, size * 0.018)} material={rgb ? diffuserMaterial : shellDeep(white)} position={[0, 0, depth / 2 - 0.02]} />
      {!bare && <mesh geometry={torus(size * 0.465, size * 0.018)} material={rgb ? diffuserMaterial : shellDeep(white)} position={[0, 0, -depth / 2 + 0.02]} />}
      {arms &&
        [0, 1, 2, 3].map((i) => {
          const a = Math.PI / 4 + (i * Math.PI) / 2
          return <mesh key={i} geometry={roundedBox(size * 0.035, size * 0.31, 0.012, 0.005, 1)} position={[Math.cos(a) * size * 0.31, Math.sin(a) * size * 0.31, back]} rotation={[0, 0, a - Math.PI / 2]} material={shellDeep(white)} />
        })}
      {arms && <mesh geometry={lathe(hubProfile(size * 0.17, 0.012), 32)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, back]} material={shellDeep(white)} />}
      <primitive object={pads} />
      {/* Pales et moyeu d'un seul tenant : un ventilateur qui tourne coûte un seul appel de dessin. */}
      <group ref={rotor} userData={{ live: true }}>
        <mesh geometry={fanRotor(size * 0.47, depth, blades)} material={rgb ? diffuserMaterial : bladeMaterial(white)} castShadow />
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
