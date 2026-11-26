import type { Gpu } from '../core/model'
import { Fan } from './fans'
import { brushed, decal, diffuserMaterial, gold, shell, shellDeep, shellSoft, steel } from './materials'
import { plane, roundedBox } from './shapes'
import { textTexture } from './textures'

/**
 * Carte graphique, couchée. Origine au centre, z vers l'avant du boîtier,
 * ventilateurs vers le bas, tranche lisible vers la vitre (x négatif).
 */
export function GraphicsCard({ gpu }: { gpu: Gpu }) {
  if (gpu.vendor === 'integre') return null
  const white = gpu.look === 'blanc'
  const L = Math.max(1.9, gpu.length / 100)
  const big = gpu.watts >= 280
  const thick = big ? 0.6 : 0.5
  const reach = 1.22
  const n = gpu.fans === 3 ? 3 : 2
  const size = Math.min(0.96, (L - 0.16) / n)
  const brand = gpu.vendor === 'nvidia' ? 'GEFORCE RTX' : gpu.vendor === 'amd' ? 'RADEON RX' : 'INTEL ARC'
  return (
    <group>
      {/* Coque, plaque arrière, radiateur */}
      <mesh geometry={roundedBox(reach, thick, L, 0.07, 4)} material={shell(white)} castShadow receiveShadow />
      <mesh geometry={roundedBox(reach - 0.06, 0.05, L - 0.06, 0.02)} position={[0, thick / 2 + 0.015, 0]} material={steel(white)} castShadow />
      <mesh geometry={roundedBox(reach - 0.3, 0.02, L * 0.34, 0.01)} position={[0, thick / 2 + 0.045, L * 0.24]} material={shellDeep(white)} />
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} geometry={roundedBox(reach - 0.36, 0.022, 0.022, 0.008)} position={[0, thick / 2 + 0.056, L * 0.11 + i * L * 0.032]} material={steel(white)} />
      ))}
      <mesh geometry={roundedBox(0.04, thick * 0.4, L - 0.5, 0.01)} position={[-reach / 2 - 0.005, -thick * 0.16, 0.02]} material={brushed} />
      {Array.from({ length: Math.round((L - 0.6) / 0.05) }, (_, i) => (
        <mesh key={i} geometry={roundedBox(0.05, thick * 0.38, 0.016, 0.004, 1)} position={[-reach / 2 - 0.006, -thick * 0.16, -L / 2 + 0.32 + i * 0.05]} material={shellDeep(white)} />
      ))}

      {/* Nom sur la tranche */}
      <mesh geometry={roundedBox(0.03, thick * 0.34, L * 0.6, 0.015)} position={[-reach / 2 - 0.012, thick * 0.24, 0]} material={shellSoft(white)} />
      <mesh
        geometry={plane(L * 0.5, 0.15)}
        rotation={[0, -Math.PI / 2, 0]}
        position={[-reach / 2 - 0.03, thick * 0.24, 0]}
        material={decal(textTexture(brand, white ? '#5f6361' : '#eef1f0', 720, 110, 78, 'center'), `gpu:${brand}:${white}`)}
      />
      {gpu.rgb && <mesh geometry={roundedBox(0.03, 0.03, L * 0.92, 0.012)} position={[-reach / 2 - 0.012, thick * 0.46, 0]} material={diffuserMaterial} />}
      <mesh
        geometry={plane(L * 0.62, 0.24)}
        rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
        position={[-0.2, thick / 2 + 0.045, -L * 0.16]}
        material={decal(textTexture(gpu.chip, white ? '#8a8d8a' : '#9aa0a2', 720, 180, 120, 'center'), `gpub:${gpu.chip}:${white}`)}
      />

      {/* Ventilateurs, dessous */}
      {Array.from({ length: n }, (_, i) => (
        <Fan key={i} size={size} depth={0.12} white={white} rgb={gpu.rgb} speed={5} position={[-0.02, -thick / 2 - 0.02, (i - (n - 1) / 2) * (size + 0.03)]} rotation={[Math.PI / 2, 0, 0]} />
      ))}

      {/* Équerre et connecteur */}
      <mesh geometry={roundedBox(reach + 0.06, thick + 0.1, 0.03, 0.01)} position={[0.05, 0, -L / 2 - 0.01]} material={brushed} />
      <mesh geometry={roundedBox(0.1, 0.04, 0.85, 0.01)} position={[reach / 2 + 0.05, thick / 2 - 0.02, -L / 2 + 0.75]} material={gold} />
      <mesh geometry={roundedBox(0.12, 0.12, 0.26, 0.02)} position={[-reach / 2 + 0.02, thick / 2 - 0.02, L * 0.06]} material={shellDeep(false)} />
    </group>
  )
}
