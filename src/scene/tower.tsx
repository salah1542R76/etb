import { useCursor } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { LESSONS } from '../core/lessons'
import { t } from '../i18n'
import type { Gpu, Kind } from '../core/model'
import { useAssembly } from '../state/assembly'
import { isPartFocus, useWorkspace } from '../state/workspace'
import { AssemblyScene } from './assembly/scene'
import { Chassis, PowerSupply } from './chassis'
import { AirCooler, LiquidCooler } from './cooling'
import { Merge, idOf } from './fused'
import { GraphicsCard } from './graphics'
import { ease } from './hotspot'
import { Tag } from './labels'
import { along, gpuCables, poseOf, pulledAt, routeOf, showTurn, type SceneLayout, type TowerPlan, type V3 } from './layout'
import { MainBoard, MemorySticks, Processor, SolidDrive } from './mainboard'
import { diffuserMaterial, rubber, shell } from './materials'
import { tube } from './shapes'

const STILL: V3 = [0, 0, 0]
/** Durée d'un trajet, sortie ou retour. */
const TRIP = 0.75
const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

type Place = 'base' | 'pulled' | 'spread'

/**
 * Une pièce qui sait se ranger, s'avancer quand on la choisit, s'écarter, ou prendre sa place en vue éclatée.
 * Elle suit un chemin qui sort par le flanc ouvert ; elle ne grandit et ne tourne qu'une fois dehors.
 */
function Piece({ kind, plan, label, spreadLabel = label, children }: { kind: Kind; plan: TowerPlan; label: V3; spreadLabel?: V3; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const open = useWorkspace((s) => s.focus === 'pc' || isPartFocus(s.focus))
  const exploded = useWorkspace((s) => s.exploded)
  const chosen = useWorkspace((s) => s.focus === kind)
  const aside = useWorkspace((s) => !s.exploded && isPartFocus(s.focus) && !!plan.aside[s.focus]?.includes(kind))
  const hovered = useWorkspace((s) => s.hover === kind)
  const visit = useWorkspace((s) => s.visit)
  const point = useWorkspace((s) => s.point)
  const base = plan.base[kind]
  const nudge = useRef(new THREE.Vector3()).current
  const trip = useRef({ key: '', place: 'base' as Place, path: [base], t: 1, from: { scale: 1, turn: STILL }, at: base })
  useCursor(hovered && open)

  useFrame((_, dt) => {
    const g = ref.current
    if (!g) return
    const spread = plan.spread[kind]
    const place: Place = exploded || aside ? 'spread' : chosen ? 'pulled' : 'base'
    const goal = place === 'spread' ? spread.at : place === 'pulled' ? pulledAt(plan, kind) : base
    const pose = place === 'spread' ? { scale: spread.scale, turn: spread.turn ?? STILL } : place === 'pulled' ? { scale: 1, turn: showTurn(kind) } : { scale: 1, turn: STILL }
    const m = trip.current
    const key = `${place}:${goal.join()}`
    if (key !== m.key) {
      // Nouveau but : on repart d'où l'on est, forme comprise, pour ne jamais sauter.
      const leave = place === 'spread' || m.place === 'spread'
      m.path = m.key ? routeOf(m.at, goal, plan.clear[kind], leave) : [goal]
      m.from = { scale: g.scale.x / (g.userData.lift ?? 1), turn: [g.rotation.x, g.rotation.y, g.rotation.z] }
      m.t = m.key && !calm ? 0 : 1
      m.key = key
      m.place = place
    }
    m.t = Math.min(1, m.t + dt / TRIP)
    m.at = along(m.path, m.t)
    const w = poseOf(m.path, m.t, place !== 'base')
    // Survol : la pièce montée s'avance d'un centimètre, la pièce étalée grossit un peu.
    const resting = m.t >= 1 && place === 'base' && hovered && open
    const o = plan.out[kind]
    const len = Math.hypot(...o) || 1
    nudge.lerp(TMP.set(o[0], o[1], o[2]).multiplyScalar(resting ? 0.1 / len : 0), ease(dt, 10))
    g.position.set(m.at[0] + nudge.x, m.at[1] + nudge.y, m.at[2] + nudge.z)
    const goalLift = place === 'spread' && (hovered || chosen) ? 1.06 : 1
    g.userData.lift = (g.userData.lift ?? 1) + (goalLift - (g.userData.lift ?? 1)) * ease(dt, 8)
    g.scale.setScalar((m.from.scale + (pose.scale - m.from.scale) * w) * g.userData.lift)
    g.rotation.set(...mix(m.from.turn, pose.turn, w))
  })

  return (
    <group
      ref={ref}
      position={base}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        // Au doigt, il n'y a pas de survol : le toucher ouvre directement la pièce.
        if (!open || e.pointerType === 'touch') return
        e.stopPropagation()
        point(kind)
      }}
      onPointerOut={() => open && hovered && point(null)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!open || e.delta > 6) return
        e.stopPropagation()
        visit(kind)
      }}
    >
      {children}
      {(exploded || (hovered && open && !chosen && !aside)) && (
        <Tag at={exploded ? spreadLabel : label} strong={chosen}>
          {LESSONS[kind].title}
        </Tag>
      )}
    </group>
  )
}

const TMP = new THREE.Vector3()
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

export function Tower({ layout }: { layout: SceneLayout }) {
  const parts = useWorkspace((s) => s.build.parts)
  const focus = useWorkspace((s) => s.focus)
  const exploded = useWorkspace((s) => s.exploded)
  const hover = useWorkspace((s) => s.hover)
  const visit = useWorkspace((s) => s.visit)
  const point = useWorkspace((s) => s.point)
  const open = focus === 'pc' || isPartFocus(focus)
  const plan = layout.tower
  // Les câbles de la carte graphique restent branchés tant qu'elle est à sa place.
  const loose = exploded || focus === 'gpu' || (isPartFocus(focus) && !!plan.aside[focus]?.includes('gpu'))
  const aio = parts.cooler.type === 'aio'
  const overview = !open
  const sig = idOf(parts.case, parts.board, parts.cpu, parts.cooler, parts.ram, parts.ssd, parts.gpu, parts.psu)
  useCursor(overview && hover === 'pc')
  // Montage en 3D : la tour laisse la place à la scène du montage, au même endroit.
  const assembling = useAssembly((s) => s.active)
  if (assembling)
    return (
      <group position={[layout.pc.pos[0], layout.pc.pos[1] + 0.14, layout.pc.pos[2]]} rotation={[0, layout.pc.turn, 0]}>
        <AssemblyScene layout={layout} />
      </group>
    )

  return (
    <group
      position={[layout.pc.pos[0], layout.pc.pos[1] + 0.14, layout.pc.pos[2]]}
      rotation={[0, layout.pc.turn, 0]}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        if (overview && e.pointerType !== 'touch') point('pc')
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

      <Piece kind="board" plan={plan} label={[-0.35, plan.board.h / 2 + 0.12, -0.3]}>
        <Merge id={`board.${sig}`}><MainBoard board={parts.board} plan={plan} /></Merge>
      </Piece>
      <Piece kind="cpu" plan={plan} label={[0, 0.5, 0]}>
        <Merge id={`cpu.${sig}`}><Processor cpu={parts.cpu} /></Merge>
      </Piece>
      <Piece kind="ssd" plan={plan} label={[0, -0.32, 0]}>
        <Merge id={`ssd.${sig}`}><SolidDrive ssd={parts.ssd} /></Merge>
      </Piece>
      <Piece kind="ram" plan={plan} label={[0, 0.92, 0]}>
        <Merge id={`ram.${sig}`}><MemorySticks ram={parts.ram} /></Merge>
      </Piece>
      {aio ? (
        <Piece kind="cooler" plan={plan} label={[plan.pump - 0.3, plan.cpu[1] - 0.55, plan.cpu[2]]}>
          <Merge id={`aio.${sig}`}><LiquidCooler cooler={parts.cooler} plan={plan} /></Merge>
        </Piece>
      ) : (
        <Piece kind="cooler" plan={plan} label={[-0.8, 0.86, 0]}>
          <Merge id={`air.${sig}`}><AirCooler cooler={parts.cooler} /></Merge>
        </Piece>
      )}
      {plan.discrete && (
        // Debout en vue éclatée : l'étiquette passe sous la tranche, côté connecteur.
        <Piece kind="gpu" plan={plan} label={[-0.6, -0.62, 0.3]} spreadLabel={[0.95, 0, 0]}>
          <Merge id={`gpu.${sig}`}><GraphicsCard gpu={parts.gpu} /></Merge>
        </Piece>
      )}
      <Piece kind="psu" plan={plan} label={[0, -0.66, 0]}>
        <Merge id={`psu.${sig}`}><PowerSupply psu={parts.psu} /></Merge>
      </Piece>

      <Merge id={`cables.${sig}.${loose}`}>
        <Cables plan={plan} white={parts.case.look === 'blanc'} gpu={loose || !plan.discrete ? null : parts.gpu} />
      </Merge>
      <InnerLight plan={plan} rgb={parts.case.rgb || parts.cooler.rgb || parts.ram.rgb} white={parts.case.look === 'blanc'} />
      {overview && hover === 'pc' && <Tag at={[0, plan.H + 0.35, 0]}>{t('scene.openPc')}</Tag>}
    </group>
  )
}

/** Câbles tressés entre le fond technique et les pièces. La prise 24 broches reste ; ceux de la carte graphique partent avec elle. */
function Cables({ plan, white, gpu }: { plan: TowerPlan; white: boolean; gpu: Gpu | null }) {
  const { tray, board } = plan
  const front = board.back + board.w
  const material = white ? shell(true) : rubber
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
      {gpu && gpuCables(plan, gpu).map((path, i) => <mesh key={`g${i}`} geometry={tube(path, 0.034, 40)} material={material} castShadow />)}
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
