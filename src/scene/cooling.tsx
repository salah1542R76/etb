import { useLayoutEffect, useRef } from 'react'
import * as THREE from 'three'
import type { Cooler } from '../core/model'
import { Fan } from './fans'
import type { TowerPlan } from './layout'
import { aluminium, brushed, copper, decal, diffuserMaterial, printed, rubber, shell, shellDeep, solid, steel } from './materials'
import { cylinder, plane, roundedBox, torus, tube } from './shapes'
import { finTexture, pumpScreen, textTexture } from './textures'

/** Ailettes empilées le long de -x, une seule instance pour toutes les lames. */
export function Fins({ count, size, gap, material }: { count: number; size: [number, number]; gap: number; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    for (let i = 0; i < count; i++) ref.current!.setMatrixAt(i, m.makeTranslation(-i * gap, 0, 0))
    ref.current!.instanceMatrix.needsUpdate = true
  }, [count, gap])
  return <instancedMesh key={count} ref={ref} args={[roundedBox(0.014, size[0], size[1], 0.004, 1), material, count]} castShadow receiveShadow />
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
  if (cooler.type === 'fourni') return <StockCooler />
  const reach = Math.min(1.5, cooler.height / 100 - 0.05)
  const count = Math.round((reach - 0.4) / 0.032)
  const finMaterial = white ? steel(true) : cooler.brand === 'be quiet!' ? steel(false) : brushed
  const towers = cooler.dual ? [-0.36, 0.4] : [0]
  const depth = cooler.dual ? 0.46 : 0.52
  const cap = -0.4 - count * 0.032
  return (
    <group>
      <mesh geometry={roundedBox(0.14, 0.42, 0.42, 0.03)} position={[-0.07, 0, 0]} material={copper} castShadow />
      <mesh geometry={roundedBox(0.06, 0.2, 0.86, 0.02)} position={[-0.16, 0, 0]} material={aluminium} />
      {towers.map((z) => (
        <group key={z} position={[0, 0, z]}>
          <group position={[-0.38, 0, 0]}>
            <Fins count={count} size={[1.2, depth]} gap={0.032} material={finMaterial} />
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
      <Fan white={white} rgb={cooler.rgb} position={[-0.42 - reach * 0.36, 0, towers.at(-1)! + depth / 2 + 0.14]} />
      {cooler.dual && <Fan white={white} rgb={cooler.rgb} position={[-0.42 - reach * 0.36, 0, 0.02]} depth={0.24} />}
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
        <mesh geometry={roundedBox(0.7, 0.7, 0.06, 0.04)} position={[0, 0, 0.02]} material={steel(white)} />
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
    </group>
  )
}
