import type { Gpu } from '../core/model'
import { Fins } from './cooling'
import { Fan } from './fans'
import { aluminium, brushed, chip, copper, decal, diffuserMaterial, gold, shell, shellSoft, steel } from './materials'
import { plane, roundedBox, slab, tube } from './shapes'
import { textTexture } from './textures'

/**
 * Nombre minimal de prises 8 broches pour alimenter la carte : la norme PCI Express CEM accorde 75 W
 * par le port et 150 W par prise 8 broches. Certaines cartes récentes ont une seule prise 12V-2x6 à la place.
 */
export const gpuPlugs = (watts: number) => Math.max(0, Math.ceil((watts - 75) / 150))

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
  const edge = -reach / 2
  // Les ailettes se voient par la tranche, entre le capot des ventilateurs et la plaque arrière.
  const finH = thick - 0.21
  const finY = -thick / 2 + 0.14 + finH / 2
  const fins = Math.floor((L - 0.46) / 0.045)
  const plugs = gpuPlugs(gpu.watts)
  return (
    <group>
      {/* Capot des ventilateurs, chanfreiné, et embouts qui ferment le radiateur */}
      <group position={[0, -thick / 2, 0]}>
        <mesh geometry={slab(reach, L, 0.14, 0.09, 0.035)} material={shell(white)} castShadow receiveShadow />
      </group>
      <mesh geometry={roundedBox(reach, thick, 0.28, 0.06)} position={[0, 0, -L / 2 + 0.14]} material={shell(white)} castShadow />
      <mesh geometry={roundedBox(reach, thick - 0.06, 0.12, 0.04)} position={[0, -0.03, L / 2 - 0.06]} material={shell(white)} castShadow />
      <group position={[-0.03, finY, -L / 2 + 0.3]} rotation={[0, Math.PI / 2, 0]}>
        <Fins count={fins} size={[finH, reach - 0.14]} gap={0.045} material={aluminium} />
      </group>

      {/* Caloducs en cuivre qui ressortent du radiateur sur la tranche */}
      {[0, 1, 2, 3].map((k) => {
        const y = finY - finH / 2 + 0.05 + k * ((finH - 0.1) / 3)
        const half = 0.26 + k * 0.1
        const zc = -L * 0.12
        return (
          <mesh key={k} geometry={tube([[edge + 0.22, y, zc - half], [edge + 0.005, y, zc - half + 0.1], [edge + 0.005, y, zc + half - 0.1], [edge + 0.22, y, zc + half]], 0.024, 28)} material={copper} />
        )
      })}

      {/* Circuit imprimé et plaque arrière */}
      <mesh geometry={roundedBox(reach - 0.02, 0.025, L - 0.1, 0.008)} position={[0.01, thick / 2 - 0.075, 0]} material={chip} />
      <mesh geometry={roundedBox(reach - 0.06, 0.05, L - 0.06, 0.02)} position={[0, thick / 2 - 0.035, 0]} material={steel(white)} castShadow />

      {/* Nom sur la tranche, au-dessus des ailettes */}
      <mesh geometry={roundedBox(0.03, 0.15, L * 0.6, 0.015)} position={[edge - 0.005, thick / 2 - 0.15, 0.04]} material={shellSoft(white)} />
      <mesh
        geometry={plane(L * 0.5, 0.12)}
        rotation={[0, -Math.PI / 2, 0]}
        position={[edge - 0.022, thick / 2 - 0.15, 0.04]}
        material={decal(textTexture(brand, white ? '#5f6361' : '#eef1f0', 720, 110, 78, 'center'), `gpu:${brand}:${white}`)}
      />
      {gpu.rgb && <mesh geometry={roundedBox(0.03, 0.03, L * 0.92, 0.012)} position={[edge - 0.008, -thick / 2 + 0.07, 0]} material={diffuserMaterial} />}
      <mesh
        geometry={plane(L * 0.62, 0.24)}
        rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
        position={[-0.2, thick / 2 - 0.009, -L * 0.16]}
        material={decal(textTexture(gpu.chip, white ? '#8a8d8a' : '#9aa0a2', 720, 180, 120, 'center'), `gpub:${gpu.chip}:${white}`)}
      />

      {/* Ventilateurs, dessous */}
      {Array.from({ length: n }, (_, i) => (
        <Fan key={i} size={size} depth={0.12} white={white} rgb={gpu.rgb} speed={5} position={[-0.02, -thick / 2 - 0.02, (i - (n - 1) / 2) * (size + 0.03)]} rotation={[Math.PI / 2, 0, 0]} />
      ))}

      {/* Équerre avec ses sorties d'écran, connecteur du port, prises d'alimentation */}
      <mesh geometry={roundedBox(reach + 0.06, thick + 0.1, 0.03, 0.01)} position={[0.05, 0, -L / 2 - 0.015]} material={brushed} />
      {[0.42, 0.18, -0.06, -0.3].map((x, i) => (
        <mesh key={x} geometry={roundedBox(i === 3 ? 0.15 : 0.19, 0.075, 0.03, 0.012)} position={[x, thick / 2 - 0.12, -L / 2 - 0.03]} material={chip} />
      ))}
      <mesh geometry={roundedBox(0.1, 0.04, 0.85, 0.01)} position={[reach / 2 + 0.02, thick / 2 - 0.075, -L / 2 + 0.75]} material={gold} />
      {Array.from({ length: plugs }, (_, i) => (
        <mesh key={i} geometry={roundedBox(0.13, 0.1, 0.22, 0.02)} position={[edge + 0.06, thick / 2 - 0.13, L * 0.06 + i * 0.25]} material={chip} />
      ))}
    </group>
  )
}
