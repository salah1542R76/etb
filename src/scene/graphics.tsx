import type { Gpu } from '../core/model'
import { Fins } from './cooling'
import { LITE, useBuilt } from './detail'
import { Fan } from './fans'
import { PLUG, cardOf, gpuPlugs, plugAt } from './layout'
import { aluminium, brushed, chip, contacts, copper, decal, diffuserMaterial, gold, shell, shellDeep, shellSoft, steel } from './materials'
import { box, cylinder, edgeSegments, plane, roundedBox, slab, strip, torus, tube } from './shapes'
import { textTexture } from './textures'

/** Contacts d'une carte PCI Express x16 : 11 puis 71 au pas de 1 mm, coupés par le détrompeur côté équerre. */
const PCIE = edgeSegments([11, 71], 0.01, 0.02)

/**
 * Carte graphique, couchée. Origine au centre, z vers l'avant du boîtier,
 * ventilateurs vers le bas, tranche lisible vers la vitre (x négatif).
 */
export function GraphicsCard({ gpu }: { gpu: Gpu }) {
  const white = gpu.look === 'blanc'
  const { L, thick, reach } = cardOf(gpu)
  const n = gpu.fans === 3 ? 3 : 2
  const size = Math.min(0.96, (L - 0.16) / n)
  const edge = -reach / 2
  const plugs = gpuPlugs(gpu.watts)
  const fanAt = (i: number) => (i - (n - 1) / 2) * (size + 0.03)

  // Menus détails, fondus avec les formes de même matière : vis, contacts, grilles, lignes du capot.
  const detail = useBuilt(
    (kit) => {
      if (gpu.vendor === 'integre') return
      const pcbY = thick / 2 - 0.075
      const top = thick / 2 - 0.01
      // Contacts dorés des deux côtés du circuit : ils dépassent un peu de chaque face.
      const start = -L / 2 + 0.325
      for (const [at, len] of PCIE) kit.add(strip(0.075, 0.031, len, 0.01), contacts(), [reach / 2 + 0.035, pcbY, start + at + len / 2])
      // Bague autour de chaque ventilateur : le capot est percé, il tient le moteur.
      for (let i = 0; i < n; i++) kit.add(torus(size * 0.49, 0.022, 48, Math.PI * 2, 8), shellDeep(white), [-0.02, -thick / 2 - 0.004, fanAt(i)], [Math.PI / 2, 0, 0])
      // Lignes du capot entre les ventilateurs et le long de la tranche.
      for (let i = 0; i < n - 1; i++) {
        const z = (fanAt(i) + fanAt(i + 1)) / 2
        // Dans les coins laissés libres entre deux bagues, pour ne pas croiser les pales.
        for (const s of [-1, 1]) kit.add(box(0.16, 0.012, 0.025), shellDeep(white), [-0.02 + s * 0.41, -thick / 2 - 0.006, z], [0, s * 0.7, 0])
      }
      kit.add(box(0.03, 0.012, L * 0.86), shellDeep(white), [edge + 0.1, -thick / 2 - 0.006, 0])
      // Plaque arrière : croisillon vissé derrière la puce, ouïes au bout des cartes longues, où l'air traverse.
      const core = -L / 2 + 0.9
      kit.add(box(0.36, 0.012, 0.36), brushed, [0.25, top + 0.006, core], [0, Math.PI / 4, 0])
      for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) kit.add(cylinder(0.022, 0.022, 0.02, 10), brushed, [0.25 + dx * 0.16, top + 0.012, core + dz * 0.16])
      if (L >= 2.6) for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) kit.add(box(0.16, 0.01, 0.035), chip, [-0.25 + r * 0.22, top + 0.004, L / 2 - 0.5 + c * 0.065])
      if (!LITE) for (let i = 0; i < 7; i++) for (const x of [-reach / 2 + 0.06, reach / 2 - 0.12]) kit.add(cylinder(0.014, 0.014, 0.014, 8), brushed, [x, top + 0.007, -L / 2 + 0.2 + (i * (L - 0.4)) / 6])
      // Équerre : sorties d'écran cerclées de métal, ouïes d'aération à côté.
      ;[0.42, 0.18, -0.06, -0.3].forEach((x, i) => kit.add(box((i === 3 ? 0.15 : 0.19) + 0.03, 0.105, 0.012), steel(false), [x, thick / 2 - 0.12, -L / 2 - 0.036]))
      const vents = Math.max(2, Math.round((thick - 0.18) / 0.06))
      for (let r = 0; r < vents; r++) for (let c = 0; c < 5; c++) kit.add(box(0.17, 0.028, 0.012), chip, [0.42 - c * 0.24, thick / 2 - 0.22 - r * 0.06, -L / 2 - 0.033])
      // Prises d'alimentation : loquet sur le côté, broches dorées au fond des alvéoles.
      for (let i = 0; i < plugs; i++) {
        const [px, py, pz] = plugAt(gpu, i)
        kit.add(box(0.03, 0.06, 0.05), chip, [px - PLUG[0] / 2 - 0.012, py + 0.02, pz])
        if (!LITE) for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) kit.add(box(0.028, 0.004, 0.028), gold, [px - 0.03 + r * 0.06, py + PLUG[1] / 2 + 0.001, pz - 0.075 + c * 0.05])
      }
    },
    [gpu.id, L, thick, reach, n, size, plugs, white],
  )
  if (gpu.vendor === 'integre') return null
  const brand = gpu.vendor === 'nvidia' ? 'GEFORCE RTX' : gpu.vendor === 'amd' ? 'RADEON RX' : 'INTEL ARC'
  // Les ailettes se voient par la tranche, entre le capot des ventilateurs et la plaque arrière.
  const finH = thick - 0.21
  const finY = -thick / 2 + 0.14 + finH / 2
  // Pas de 3 mm : assez serré pour se lire comme un radiateur, assez large pour voir au travers.
  const fins = Math.floor((L - 0.46) / 0.03)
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
        <Fins count={fins} size={[finH, reach - 0.14]} gap={0.03} material={aluminium} />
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

      {/* Ventilateurs, dessous, sans cadre : le capot les tient */}
      {Array.from({ length: n }, (_, i) => (
        <Fan key={i} size={size} depth={0.12} white={white} rgb={gpu.rgb} speed={5} blades={9} bare position={[-0.02, -thick / 2 - 0.02, fanAt(i)]} rotation={[Math.PI / 2, 0, 0]} />
      ))}

      {/* Équerre avec ses sorties d'écran, prises d'alimentation */}
      <mesh geometry={roundedBox(reach + 0.06, thick + 0.1, 0.03, 0.01)} position={[0.05, 0, -L / 2 - 0.015]} material={brushed} />
      {[0.42, 0.18, -0.06, -0.3].map((x, i) => (
        <mesh key={x} geometry={roundedBox(i === 3 ? 0.15 : 0.19, 0.075, 0.03, 0.012)} position={[x, thick / 2 - 0.12, -L / 2 - 0.03]} material={chip} />
      ))}
      {Array.from({ length: plugs }, (_, i) => (
        <mesh key={i} geometry={roundedBox(...PLUG, 0.02)} position={plugAt(gpu, i)} material={chip} />
      ))}
      <primitive object={detail} />
    </group>
  )
}

const PIPE = 0.02
