import type { Gpu } from '../core/model'
import { Fins } from './cooling'
import { Fan } from './fans'
import { PLUG, cardOf, gpuPlugs, plugAt } from './layout'
import { aluminium, brushed, chip, copper, decal, diffuserMaterial, gold, shell, shellSoft, steel } from './materials'
import { plane, roundedBox, slab, tube } from './shapes'
import { textTexture } from './textures'

/**
 * Carte graphique, couchée. Origine au centre, z vers l'avant du boîtier,
 * ventilateurs vers le bas, tranche lisible vers la vitre (x négatif).
 */
export function GraphicsCard({ gpu }: { gpu: Gpu }) {
  if (gpu.vendor === 'integre') return null
  const white = gpu.look === 'blanc'
  const { L, thick, reach } = cardOf(gpu)
  const n = gpu.fans === 3 ? 3 : 2
  const size = Math.min(0.96, (L - 0.16) / n)
  const brand = gpu.vendor === 'nvidia' ? 'GEFORCE RTX' : gpu.vendor === 'amd' ? 'RADEON RX' : 'INTEL ARC'
  const edge = -reach / 2
  // Les ailettes se voient par la tranche, entre le capot des ventilateurs et la plaque arrière.
  const finH = thick - 0.21
  const finY = -thick / 2 + 0.14 + finH / 2
  const fins = Math.floor((L - 0.46) / 0.045)
  const plugs = gpuPlugs(gpu.watts)
  // Bandeau du nom juste sous le circuit ; les caloducs restent entre le capot et lui, sans le toucher.
  const stripY = thick / 2 - 0.12
  const pipeLow = -thick / 2 + 0.145 + PIPE
  const pipeHigh = stripY - 0.04 - 0.01 - PIPE
  return (
    <group>
      {/* Capot des ventilateurs, chanfreiné, et embouts qui ferment le radiateur */}
      {/* Le radiateur s'arrête avant le port : il passe au-dessus des plats de la carte mère sans les toucher. */}
      <group position={[-0.05, -thick / 2, 0]}>
        <mesh geometry={slab(reach - 0.1, L, 0.14, 0.09, 0.035)} material={shell(white)} castShadow receiveShadow />
      </group>
      <mesh geometry={roundedBox(reach - 0.1, thick, 0.28, 0.06)} position={[-0.05, 0, -L / 2 + 0.14]} material={shell(white)} castShadow />
      <mesh geometry={roundedBox(reach - 0.1, thick - 0.06, 0.12, 0.04)} position={[-0.05, -0.03, L / 2 - 0.06]} material={shell(white)} castShadow />
      <group position={[-0.03, finY, -L / 2 + 0.3]} rotation={[0, Math.PI / 2, 0]}>
        <Fins count={fins} size={[finH, reach - 0.14]} gap={0.045} material={aluminium} />
      </group>

      {/* Caloducs en cuivre qui ressortent du radiateur sur la tranche, sous le bandeau du nom */}
      {[0, 1, 2, 3].map((k) => {
        const y = pipeLow + k * ((pipeHigh - pipeLow) / 3)
        const half = 0.24 + k * 0.09
        const zc = -L * 0.12
        return (
          <mesh key={k} geometry={tube([[edge + 0.22, y, zc - half], [edge + 0.005, y, zc - half + 0.1], [edge + 0.005, y, zc + half - 0.1], [edge + 0.22, y, zc + half]], PIPE, 28)} material={copper} />
        )
      })}

      {/* Circuit imprimé et plaque arrière */}
      <mesh geometry={roundedBox(reach - 0.02, 0.025, L - 0.1, 0.008)} position={[0.01, thick / 2 - 0.075, 0]} material={chip} />
      <mesh geometry={roundedBox(reach - 0.08, 0.05, L - 0.06, 0.02)} position={[-0.04, thick / 2 - 0.035, 0]} material={steel(white)} castShadow />

      {/* Nom sur la tranche, entre les caloducs et les prises */}
      <mesh geometry={roundedBox(0.03, 0.08, L * 0.6, 0.012)} position={[edge - 0.005, stripY, 0.04]} material={shellSoft(white)} />
      <mesh
        geometry={plane(0.63, 0.07)}
        rotation={[0, -Math.PI / 2, 0]}
        position={[edge - 0.022, stripY, 0.04]}
        material={decal(textTexture(brand, white ? '#5f6361' : '#eef1f0', 720, 80, 60, 'center'), `gpu:${brand}:${white}`)}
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
        <mesh key={i} geometry={roundedBox(...PLUG, 0.02)} position={plugAt(gpu, i)} material={chip} />
      ))}
    </group>
  )
}

const PIPE = 0.02
