import { useCursor } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { LESSONS } from '../core/lessons'
import type { Kind } from '../core/model'
import { isPartFocus, useWorkspace } from '../state/workspace'
import { Chassis, PowerSupply } from './chassis'
import { AirCooler, LiquidCooler } from './cooling'
import { Merge, idOf } from './fused'
import { GraphicsCard } from './graphics'
import { ease } from './hotspot'
import { Tag } from './labels'
import { PULL, type SceneLayout, type TowerPlan, type V3 } from './layout'
import { MainBoard, MemorySticks, Processor, SolidDrive } from './mainboard'
import { diffuserMaterial, rubber, shell } from './materials'
import { tube } from './shapes'

const GOAL = new THREE.Vector3()
const STILL: V3 = [0, 0, 0]
/** Légère rotation de présentation quand la pièce est choisie. */
const SHOW: V3 = [0, -0.16, 0]

/** Une pièce qui sait se ranger, s'avancer quand on la choisit, ou prendre sa place en vue éclatée. */
function Piece({ kind, base, out, spread, label, children }: { kind: Kind; base: V3; out: V3; spread: { at: V3; scale: number; turn?: V3 }; label: V3; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const open = useWorkspace((s) => s.focus === 'pc' || isPartFocus(s.focus))
  const exploded = useWorkspace((s) => s.exploded)
  const chosen = useWorkspace((s) => s.focus === kind)
  const hovered = useWorkspace((s) => s.hover === kind)
  const visit = useWorkspace((s) => s.visit)
  const point = useWorkspace((s) => s.point)
  useCursor(hovered && open)

  useFrame((_, dt) => {
    if (!ref.current) return
    const f = chosen ? PULL : hovered && open ? 0.07 : 0
    if (exploded) GOAL.set(...spread.at)
    else GOAL.set(base[0] + out[0] * f, base[1] + out[1] * f, base[2] + out[2] * f)
    ref.current.position.lerp(GOAL, ease(dt, exploded ? 3.2 : 5))
    const size = exploded ? spread.scale * (hovered || chosen ? 1.06 : 1) : 1
    ref.current.scale.setScalar(ref.current.scale.x + (size - ref.current.scale.x) * ease(dt, 5))
    const turn = exploded ? (spread.turn ?? STILL) : chosen ? SHOW : STILL
    const r = ref.current.rotation
    const k = ease(dt, 4)
    r.set(r.x + (turn[0] - r.x) * k, r.y + (turn[1] - r.y) * k, r.z + (turn[2] - r.z) * k)
  })

  return (
    <group
      ref={ref}
      position={base}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        if (!open) return
        e.stopPropagation()
        point(kind)
      }}
      onPointerOut={() => open && point(null)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!open || e.delta > 6) return
        e.stopPropagation()
        visit(kind)
      }}
    >
      {children}
      {(exploded || (hovered && open && !chosen)) && (
        <Tag at={label} strong={chosen}>
          {LESSONS[kind].title}
        </Tag>
      )}
    </group>
  )
}

export function Tower({ layout }: { layout: SceneLayout }) {
  const parts = useWorkspace((s) => s.build.parts)
  const focus = useWorkspace((s) => s.focus)
  const exploded = useWorkspace((s) => s.exploded)
  const hover = useWorkspace((s) => s.hover)
  const visit = useWorkspace((s) => s.visit)
  const point = useWorkspace((s) => s.point)
  const open = focus === 'pc' || isPartFocus(focus)
  const plan = layout.tower
  const { at, out } = plan
  const aio = parts.cooler.type === 'aio'
  const overview = !open
  const sig = idOf(parts.case, parts.board, parts.cpu, parts.cooler, parts.ram, parts.ssd, parts.gpu, parts.psu)
  useCursor(overview && hover === 'pc')

  return (
    <group
      position={[layout.pc.pos[0], layout.pc.pos[1] + 0.14, layout.pc.pos[2]]}
      rotation={[0, layout.pc.turn, 0]}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        if (overview) point('pc')
      }}
      onPointerOut={() => overview && point(null)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 6) return
        e.stopPropagation()
        if (overview) visit('pc')
      }}
    >
      <Merge id={`case.${sig}`}>
        <Chassis box={parts.case} plan={plan} open={open} exploded={exploded} />
      </Merge>

      <Piece kind="board" spread={plan.spread.board} base={at.board} out={out.board} label={[0, -plan.board.h / 2 - 0.24, 0.6]}>
        <Merge id={`board.${sig}`}><MainBoard board={parts.board} plan={plan} /></Merge>
      </Piece>
      <Piece kind="cpu" spread={plan.spread.cpu} base={[plan.tray - 0.1, plan.cpu[1], plan.cpu[2]]} out={out.cpu} label={[0, 0.5, 0]}>
        <Merge id={`cpu.${sig}`}><Processor cpu={parts.cpu} /></Merge>
      </Piece>
      <Piece kind="ssd" spread={plan.spread.ssd} base={at.ssd} out={out.ssd} label={[0, -0.32, 0]}>
        <Merge id={`ssd.${sig}`}><SolidDrive ssd={parts.ssd} /></Merge>
      </Piece>
      <Piece kind="ram" spread={plan.spread.ram} base={at.ram} out={out.ram} label={[0, 0.92, 0]}>
        <Merge id={`ram.${sig}`}><MemorySticks ram={parts.ram} /></Merge>
      </Piece>
      {aio ? (
        <Piece kind="cooler" spread={plan.spread.cooler} base={[0, 0, 0]} out={out.cooler} label={[0, plan.H + 0.2, 0]}>
          <Merge id={`aio.${sig}`}><LiquidCooler cooler={parts.cooler} plan={plan} /></Merge>
        </Piece>
      ) : (
        <Piece kind="cooler" spread={plan.spread.cooler} base={[plan.tray - 0.13, plan.cpu[1], plan.cpu[2]]} out={out.cooler} label={[-0.8, 0.86, 0]}>
          <Merge id={`air.${sig}`}><AirCooler cooler={parts.cooler} /></Merge>
        </Piece>
      )}
      {parts.gpu.vendor !== 'integre' && (
        <Piece kind="gpu" spread={plan.spread.gpu} base={at.gpu} out={out.gpu} label={[-0.6, -0.62, 0.3]}>
          <Merge id={`gpu.${sig}`}><GraphicsCard gpu={parts.gpu} /></Merge>
        </Piece>
      )}
      <Piece kind="psu" spread={plan.spread.psu} base={at.psu} out={out.psu} label={[0, -0.66, 0]}>
        <Merge id={`psu.${sig}`}><PowerSupply psu={parts.psu} /></Merge>
      </Piece>

      <Merge id={`cables.${sig}.${exploded || focus === 'gpu' || focus === 'board'}`}>
        <Cables plan={plan} white={parts.case.look === 'blanc'} hidden={exploded || focus === 'gpu' || focus === 'board' || parts.gpu.vendor === 'integre'} gpuLength={Math.max(1.9, parts.gpu.length / 100)} />
      </Merge>
      <InnerLight plan={plan} rgb={parts.case.rgb || parts.cooler.rgb || parts.ram.rgb} white={parts.case.look === 'blanc'} />
      {overview && hover === 'pc' && <Tag at={[0, plan.H + 0.35, 0]}>Ouvrir le PC</Tag>}
    </group>
  )
}

/** Câbles tressés entre le fond technique et les pièces. Rangés quand on démonte. */
function Cables({ plan, white, hidden, gpuLength }: { plan: TowerPlan; white: boolean; hidden: boolean; gpuLength: number }) {
  if (hidden) return null
  const { tray, board, shroud } = plan
  const front = board.back + board.w
  const material = white ? shell(true) : rubber
  const gz = board.back + gpuLength * 0.56
  const gy = board.top - 1.8
  return (
    <group>
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          geometry={tube([[tray + 0.04, board.top - 1.1 - i * 0.09, front + 0.26], [tray - 0.2, board.top - 1.06 - i * 0.09, front + 0.16], [tray - 0.14, board.top - 1.08 - i * 0.09, front - 0.06]], 0.032, 24)}
          material={material}
          castShadow
        />
      ))}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          geometry={tube([[tray + 0.04, shroud + 0.5, front + 0.24 + i * 0.07], [tray - 0.5, shroud + 0.62, front + 0.2 + i * 0.06], [tray - 1.1, gy + 0.28, gz + 0.26 + i * 0.07], [tray - 1.24, gy + 0.2, gz + i * 0.07]], 0.034, 36)}
          material={material}
          castShadow
        />
      ))}
    </group>
  )
}

/** Lueur à l'intérieur : suit la teinte des pièces lumineuses. */
function InnerLight({ plan, rgb, white }: { plan: TowerPlan; rgb: boolean; white: boolean }) {
  const ref = useRef<THREE.PointLight>(null)
  const night = useWorkspace((s) => s.night)
  const open = useWorkspace((s) => s.focus === 'pc' || isPartFocus(s.focus))
  useFrame((_, dt) => {
    if (!ref.current) return
    const goal = (rgb ? (night ? 22 : 8) : night ? 6 : 7) * (white ? 0.22 : 1)
    ref.current.intensity += (goal - ref.current.intensity) * ease(dt, 4)
    ref.current.color.copy(diffuserMaterial.emissive)
  })
  return (
    <>
      <pointLight ref={ref} position={[-0.35, plan.H * 0.66, 0.5]} distance={7} decay={2} intensity={0} />
      {open && <pointLight position={[-plan.W - 1.6, plan.H * 0.85, 0.9]} distance={12} decay={1.7} intensity={(night ? 14 : 34) * (white ? 0.1 : 1)} color="#fffaf2" />}
    </>
  )
}
