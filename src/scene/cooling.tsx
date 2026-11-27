import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Cooler } from '../core/model'
import { LITE, useBuilt } from './detail'
import { Fan } from './fans'
import type { TowerPlan } from './layout'
import { aluminium, brushed, chip, copper, decal, diffuserMaterial, printed, rubber, shell, shellDeep, solid, steel } from './materials'
import { box, cylinder, plane, roundedBox, torus, tube } from './shapes'
import { finTexture, pumpScreen, textTexture } from './textures'

/**
 * Ailettes empilées le long de -x, une seule instance pour toutes les lames. Lames à arêtes vives : douze triangles chacune.
 * `wave` : une lame sur deux un peu plus courte en profondeur, le bord dentelé des vrais ventirads.
 */
export function Fins({ count, size, gap, material, wave = 0 }: { count: number; size: [number, number]; gap: number; material: THREE.Material; wave?: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const s = new THREE.Matrix4()
    for (let i = 0; i < count; i++) ref.current!.setMatrixAt(i, m.makeTranslation(-i * gap, 0, 0).multiply(s.makeScale(1, 1, 1 - (i % 2) * wave)))
    ref.current!.instanceMatrix.needsUpdate = true
  }, [count, gap, wave])
  return <instancedMesh key={count} ref={ref} args={[box(0.014, size[0], size[1]), material, count]} castShadow receiveShadow />
}

/** Caloducs d'une tour : hauteur, et décalage en profondeur pour qu'ils ne soient pas alignés comme dans un peigne. */
const PIPES: [number, number][] = [
  [-0.42, -0.07],
  [-0.14, 0.07],
  [0.14, -0.07],
  [0.42, 0.07],
]

/** Refroidissement à air. Origine : le centre du processeur, x négatif vers la vitre. */
export function AirCooler({ cooler }: { cooler: Cooler }) {
  const white = cooler.look === 'blanc'
  const reach = Math.min(1.5, cooler.height / 100 - 0.05)
  const count = Math.round((reach - 0.4) / 0.032)
  const finMaterial = white ? steel(true) : cooler.brand === 'be quiet!' ? steel(false) : brushed
  const towers = cooler.dual ? [-0.36, 0.4] : [0]
  const depth = cooler.dual ? 0.46 : 0.52
  const cap = -0.4 - count * 0.032
  const fanX = -0.42 - reach * 0.36
  const fans: [number, number][] = [[towers.at(-1)! + depth / 2 + 0.14, 0.25], ...(cooler.dual ? [[0.02, 0.24] as [number, number]] : [])]
  // Vis à ressort aux bouts de la barre de fixation, agrafes en fil qui tiennent les ventilateurs aux ailettes.
  const detail = useBuilt(
    (kit) => {
      if (cooler.type === 'fourni') return
      for (const z of [-0.4, 0.4]) {
        kit.add(cylinder(0.04, 0.04, 0.05, 16), brushed, [-0.215, 0, z], [0, 0, Math.PI / 2])
        kit.add(cylinder(0.028, 0.028, 0.06, 12), steel(false), [-0.165, 0, z], [0, 0, Math.PI / 2])
      }
      if (LITE) return
      for (const [fz, fd] of fans)
        for (const y of [-0.62, 0.62]) for (const dx of [-0.42, 0.42]) kit.add(cylinder(0.009, 0.009, fd / 2 + 0.16, 6), steel(false), [fanX + dx, y, fz - fd / 2 - 0.03], [Math.PI / 2, 0, 0])
    },
    [cooler.id, count, depth],
  )
  if (cooler.type === 'fourni') return <StockCooler />
  return (
    <group>
      <mesh geometry={roundedBox(0.14, 0.42, 0.42, 0.03)} position={[-0.07, 0, 0]} material={copper} castShadow />
      <mesh geometry={roundedBox(0.06, 0.2, 0.86, 0.02)} position={[-0.16, 0, 0]} material={aluminium} />
      {towers.map((z) => (
        <group key={z} position={[0, 0, z]}>
          <group position={[-0.38, 0, 0]}>
            <Fins count={count} size={[1.2, depth]} gap={0.032} material={finMaterial} wave={0.07} />
          </group>
          {/* Capot supérieur, avec un plat en retrait ; les caloducs le traversent et finissent en bouchons */}
          <mesh geometry={roundedBox(0.05, 1.22, depth + 0.02, 0.03)} position={[cap, 0, 0]} material={shell(white)} castShadow />
          <mesh geometry={roundedBox(0.012, 1.02, depth - 0.12, 0.006, 1)} position={[cap - 0.029, 0, 0]} material={shellDeep(white)} />
          {PIPES.map(([y, dz]) => (
            <mesh key={y} geometry={tube([[-0.1, y * 0.32, -z * 0.82], [-0.2, y * 0.7, -z * 0.45], [-0.36, y, dz], [cap, y, dz]], 0.034, 30)} material={copper} castShadow />
          ))}
          {PIPES.map(([y, dz]) => (
            <mesh key={y} geometry={cylinder(0.036, 0.036, 0.04, 16)} rotation={[0, 0, Math.PI / 2]} position={[cap - 0.04, y, dz]} material={aluminium} />
          ))}
        </group>
      ))}
      <mesh
        geometry={plane(depth - 0.06, (depth - 0.06) * 0.18)}
        rotation={[0, -Math.PI / 2, 0]}
        position={[cap - 0.037, 0, towers[0]!]}
        material={decal(textTexture(cooler.brand, white ? '#6b6e6c' : '#bfc3c4', 512, 90, 60, 'center'), `cool:${cooler.id}`)}
      />
      {fans.map(([fz, fd]) => (
        <Fan key={fz} white={white} rgb={cooler.rgb} position={[fanX, 0, fz]} depth={fd} />
      ))}
      <primitive object={detail} />
    </group>
  )
}

function StockCooler() {
  return (
    <group rotation={[0, -Math.PI / 2, 0]}>
      {/* Posé sur la plaque du processeur, sans jour. */}
      <mesh geometry={cylinder(0.46, 0.4, 0.3, 48)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.15]} material={brushed} castShadow />
      {Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2
        return <mesh key={i} geometry={roundedBox(0.02, 0.2, 0.3, 0.005, 1)} position={[Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.15]} rotation={[0, 0, a + Math.PI / 2]} material={brushed} />
      })}
      <Fan size={0.98} depth={0.2} white={false} rgb={false} position={[0, 0, 0.41]} />
    </group>
  )
}

/** Refroidissement liquide. Origine : le repère de la tour. */
export function LiquidCooler({ cooler, plan }: { cooler: Cooler; plan: TowerPlan }) {
  const white = cooler.look === 'blanc'
  const { x, y, z, unit, n, length, port } = plan.rad
  const [, cy, cz] = plan.cpu
  const core = unit * n
  const tank = (length - core) / 2
  const fans = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * unit)
  const fins = solid(`radfin:${white}`, { color: white ? '#d9d8d2' : '#2b2e31', roughness: 0.55, metalness: 0.5, map: finTexture() })
  // Sous les ventilateurs du radiateur : les tuyaux y passent sans les toucher.
  const below = y - 0.395 - 0.12
  const detail = useBuilt(
    (kit) => {
      // Raccords coudés sur la pompe, bagues serties au bout des tuyaux côté radiateur.
      for (const i of [0, 1]) {
        kit.add(cylinder(0.082, 0.082, 0.12, 20), brushed, [plan.pump - 0.14 - i * 0.16, cy + 0.38, cz - 0.04])
        kit.add(cylinder(0.074, 0.074, 0.09, 20), shellDeep(white), [x + 0.3 - i * 0.25, y - 0.3, port])
      }
      // Bouchon de remplissage au bout du réservoir avant (le dessus touche presque le toit), fentes le long des flasques.
      kit.add(cylinder(0.05, 0.05, 0.03, 16), brushed, [x, y, z + core / 2 + tank + 0.012], [Math.PI / 2, 0, 0])
      for (const s of [-1, 1]) for (const f of fans) for (const d of [-0.41, 0.41]) kit.add(box(0.01, 0.05, 0.03), chip, [x + s * (unit / 2 + 0.001), y, z + f + d * unit])
      // Pompe : nervures autour du corps, étrier en croix avec ses vis moletées.
      kit.within([plan.pump, cy, cz], [0, -Math.PI / 2, 0], (k) => {
        const ribs = LITE ? 12 : 24
        for (let i = 0; i < ribs; i++) {
          const a = (i / ribs) * Math.PI * 2
          k.add(box(0.016, 0.03, 0.26), shellDeep(white), [Math.cos(a) * 0.352, Math.sin(a) * 0.352, 0.2], [0, 0, a])
        }
        for (const t of [Math.PI / 4, -Math.PI / 4]) k.add(box(0.96, 0.12, 0.05), steel(white), [0, 0, 0.02], [0, 0, t])
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) k.add(cylinder(0.045, 0.045, 0.06, 16), brushed, [sx * 0.33, sy * 0.33, 0.07], [Math.PI / 2, 0, 0])
      })
    },
    // Valeurs simples seulement : `plan` change d'objet à chaque changement du bureau.
    [cooler.id, plan.pump, cy, cz, x, y, z, unit, n, length, port],
  )
  return (
    <group>
      {/* Radiateur : faisceau d'ailettes entre deux flasques, réservoirs aux deux bouts */}
      <group position={[x, y, z]}>
        <mesh geometry={plane(unit - 0.06, core)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.125, 0]} material={fins} />
        <mesh geometry={plane(unit - 0.06, core)} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.125, 0]} material={fins} />
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={roundedBox(0.035, 0.27, core, 0.012)} position={[s * (unit / 2 - 0.0175), 0, 0]} material={steel(white)} castShadow />
        ))}
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={roundedBox(unit + 0.04, 0.3, tank, 0.04)} position={[0, 0, s * (core + tank) / 2]} material={shell(white)} castShadow />
        ))}
        {[0, 1].map((i) => (
          <mesh key={i} geometry={cylinder(0.075, 0.075, 0.12, 24)} position={[0.3 - i * 0.25, -0.21, port - z]} material={brushed} />
        ))}
        {fans.map((f) => (
          <Fan key={f} size={unit} white={white} rgb={cooler.rgb} position={[0, -0.27, f]} rotation={[Math.PI / 2, 0, 0]} />
        ))}
      </group>
      {/* Pompe sur le processeur : sa plaque froide repose sur la plaque métallique */}
      <group position={[plan.pump, cy, cz]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh geometry={cylinder(0.34, 0.36, 0.4, 56)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.22]} material={shell(white)} castShadow />
        <mesh geometry={torus(0.31, 0.022)} position={[0, 0, 0.43]} material={cooler.rgb ? diffuserMaterial : shellDeep(white)} />
        <mesh geometry={cylinder(0.285, 0.285, 0.02, 56)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.425]} material={cooler.lcd ? printed(pumpScreen(), 'pump', 0.25) : shellDeep(false)} />
        {!cooler.lcd && (
          <mesh geometry={plane(0.4, 0.09)} position={[0, 0, 0.4372]} material={decal(textTexture(cooler.brand, '#d7dadb', 512, 110, 72, 'center'), `pump:${cooler.id}`)} />
        )}
      </group>
      {/* Tuyaux : ils montent de la pompe, reculent sous le radiateur et entrent dans le réservoir arrière */}
      {[0, 1].map((i) => {
        const px = x + 0.3 - i * 0.25
        const sx = plan.pump - 0.26 - i * 0.16
        return (
          <mesh
            key={i}
            geometry={tube(
              [
                [plan.pump - 0.14 - i * 0.16, cy + 0.26, cz - 0.04],
                [sx, cy + 0.5, cz - 0.16],
                [(sx + px) / 2, Math.max(cy + 0.5, below), port + 0.05],
                [px, below + 0.1, port],
                [px, y - 0.25, port],
              ],
              0.062,
              56,
            )}
            material={white ? shell(true) : rubber}
            castShadow
          />
        )
      })}
      <primitive object={detail} />
    </group>
  )
}
