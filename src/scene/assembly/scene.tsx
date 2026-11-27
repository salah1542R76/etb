import type { CameraControls } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { assemblySteps, type AssemblyStepId } from '../../core/assembly'
import type { BuildParts, Kind } from '../../core/model'
import { useAssembly } from '../../state/assembly'
import { useWorkspace } from '../../state/workspace'
import { t } from '../../i18n'
import { useLang } from '../../i18n/react'
import { Chassis, PowerSupply } from '../chassis'
import { AirCooler, LiquidCooler } from '../cooling'
import { Merge, idOf } from '../fused'
import { GraphicsCard } from '../graphics'
import { Tag } from '../labels'
import { fromTower, gpuCables, type SceneLayout, type TowerPlan, type V3 } from '../layout'
import { MainBoard, MemorySticks, Processor, SolidDrive } from '../mainboard'
import { brushed, chip, gold, rubber, shell, solid, steel } from '../materials'
import { cylinder, roundedBox, torus } from '../shapes'
import { BENCH_TOP, BENCH_TURN, DURATION, benchCenter, boardCenter, coversFor, holes, sample, shotOf, slotY, span, type Key } from './motion'

const FOV = 28
const calm = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Où en est chaque étape : -1 pas encore, 0 à 1 en cours, 1 faite. Lu à chaque image, sans rendu React. */
type Phase = (id: AssemblyStepId) => number
const PhaseContext = createContext<Phase>(() => 1)
const usePhase = () => useContext(PhaseContext)

const highlight = new THREE.MeshBasicMaterial({ color: '#3ddc97', transparent: true, opacity: 0.4, depthWrite: false, toneMapped: false })
const paste = solid('paste', { color: '#9aa0a3', roughness: 0.6 })
const cardboard = solid('carton', { color: '#b9936a', roughness: 0.95 })
const brass = solid('laiton', { color: '#c9a64a', roughness: 0.35, metalness: 0.85 })

/** Le montage en 3D : la scène suit l'étape du panneau, les pièces arrivent de l'extérieur jusqu'à leur place. */
export function AssemblyScene({ layout }: { layout: SceneLayout }) {
  // Abonné à la langue : les étiquettes des pièces se redessinent quand elle change.
  useLang()
  const parts = useWorkspace((s) => s.build.parts)
  const plan = layout.tower
  const steps = useMemo(() => assemblySteps(parts), [parts])
  const order = useMemo(() => Object.fromEntries(steps.map((s, i) => [s.id, i])) as Record<AssemblyStepId, number>, [steps])
  const step = useAssembly((s) => s.step)
  const bare = useAssembly((s) => s.bare)
  const current = steps[step]!.id
  const invalidate = useThree((s) => s.invalidate)
  const clock = useRef({ key: '', step: -1, t: 0 })

  // L'horloge de l'étape : avance pendant la lecture, repart à zéro à chaque étape ou « rejouer ».
  useFrame((_, dt) => {
    const s = useAssembly.getState()
    const c = clock.current
    const key = `${s.step}:${s.run}`
    if (key !== c.key) {
      // Mouvement réduit : on arrive directement à la fin d'une nouvelle étape ; « rejouer » anime quand même.
      c.t = calm && s.step !== c.step ? DURATION : 0
      c.key = key
      c.step = s.step
    }
    if (s.playing && c.t < DURATION) {
      c.t = Math.min(DURATION, c.t + Math.min(dt, 0.1))
      invalidate()
      if (c.t >= DURATION) useAssembly.setState({ playing: false, ended: true })
    }
  }, -1)

  const phase = useMemo<Phase>(
    () => (id) => {
      const i = order[id]
      const at = useAssembly.getState().step
      return i < at ? 1 : i > at ? -1 : clock.current.t / DURATION
    },
    [order],
  )

  const sig = idOf(parts.case, parts.board, parts.cpu, parts.cooler, parts.ram, parts.ssd, parts.gpu, parts.psu)
  const aio = parts.cooler.type === 'aio'
  const hideCase = bare || current === 'rangement'
  const closed = current === 'verifs'

  return (
    <PhaseContext.Provider value={phase}>
      <AssemblyCamera layout={layout} id={current} parts={parts} />
      <Clickable kind="case">
        <group visible={!hideCase}>
          <Merge id={`asm.case.${sig}`}>
            <Chassis box={parts.case} plan={plan} open={!closed} exploded={false} />
          </Merge>
        </group>
      </Clickable>
      <Standoffs size={parts.board.size} tower={plan} current={current === 'boitier'} />
      <Bench plan={plan} />
      <BoardRig plan={plan} parts={parts} sig={sig} current={current} />
      <IoShield plan={plan} current={current === 'carte'} />
      <BoardScrews plan={plan} parts={parts} />
      {aio && (
        <Mover id="refroidissement" kind="cooler" base={[0, 0, 0]} keys={[{ at: 0, off: [-3.6, 0.5, 0.2] }, { at: 0.5, off: [-0.7, 0.15, 0] }, { at: 0.85, off: [0, 0, 0] }]}>
          <Merge id={`asm.aio.${sig}`}><LiquidCooler cooler={parts.cooler} plan={plan} /></Merge>
        </Mover>
      )}
      {aio && current === 'refroidissement' && (
        <>
          <Spot at={[plan.pump - 0.05, plan.cpu[1], plan.cpu[2]]} size={[0.12, 0.62, 0.62]} label={t('spot.pump')} />
          <Spot at={[plan.tray - 0.05, plan.board.top - 0.1, plan.board.back + 1.62]} size={[0.08, 0.08, 0.16]} label="AIO_PUMP" />
        </>
      )}
      <Mover id="alim" kind="psu" base={plan.base.psu} keys={[{ at: 0, off: [-3.4, 0.15, 0] }, { at: 0.7, off: [0, 0, 0] }]}>
        <Merge id={`asm.psu.${sig}`}><PowerSupply psu={parts.psu} /></Merge>
      </Mover>
      <PsuScrews plan={plan} current={current === 'alim'} />
      {plan.discrete && <Graphics plan={plan} parts={parts} sig={sig} current={current === 'gpu'} />}
      <PowerCables plan={plan} parts={parts} white={parts.case.look === 'blanc'} current={current === 'cables'} />
      <FrontCables plan={plan} white={parts.case.look === 'blanc'} current={current === 'facade'} />
      <Tidy plan={plan} white={parts.case.look === 'blanc'} />
      {closed && <Checks plan={plan} parts={parts} />}
    </PhaseContext.Provider>
  )
}

/** Toucher une pièce ouvre sa fiche dans le panneau. Un glissé (rotation de la caméra) ne compte pas. */
function Clickable({ kind, children }: { kind: Kind; children: ReactNode }) {
  return (
    <group
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 6) return
        e.stopPropagation()
        useAssembly.getState().set({ info: kind })
      }}
    >
      {children}
    </group>
  )
}

/**
 * Une pièce qui arrive à sa place. `base` : origine du modèle une fois posé ; `pivot` : point autour duquel il tourne,
 * dans le repère du modèle. Cachée avant son étape ; avec `gone`, elle disparaît une fois partie (cache retiré).
 */
function Mover({ id, kind, base, pivot = [0, 0, 0], keys, gone = false, children }: { id: AssemblyStepId; kind?: Kind; base: V3; pivot?: V3; keys: readonly Key[]; gone?: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const phase = usePhase()
  useFrame(() => {
    const g = ref.current
    if (!g) return
    const p = phase(id)
    g.visible = p >= 0 && !(gone && p >= 1)
    if (!g.visible) return
    const { off, turn } = sample(keys, p)
    g.position.set(base[0] + pivot[0] + off[0], base[1] + pivot[1] + off[1], base[2] + pivot[2] + off[2])
    g.rotation.set(turn[0], turn[1], turn[2])
  })
  const body = (
    <group ref={ref} visible={false}>
      <group position={[-pivot[0], -pivot[1], -pivot[2]]}>{children}</group>
    </group>
  )
  return kind ? <Clickable kind={kind}>{body}</Clickable> : body
}

/** Zone qui pulse là où la pièce doit aller, avec son nom tel qu'il est imprimé sur la carte. */
function Spot({ at, size, label }: { at: V3; size: V3; label?: string }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    highlight.opacity = 0.22 + 0.22 * (0.5 + 0.5 * Math.sin(clock.elapsedTime * 4))
  })
  return (
    <group position={at}>
      <mesh ref={ref} geometry={roundedBox(size[0], size[1], size[2], Math.min(...size) / 4, 1)} material={highlight} renderOrder={6} raycast={() => null} />
      {label && <Tag at={[-size[0] / 2 - 0.08, size[1] / 2 + 0.06, 0]}>{label}</Tag>}
    </group>
  )
}

/** Entretoises vissées une à une dans le fond du boîtier. */
function Standoffs({ size, tower, current }: { size: BuildParts['board']['size']; tower: TowerPlan; current: boolean }) {
  const list = holes(tower, size)
  const phase = usePhase()
  const refs = useRef<(THREE.Mesh | null)[]>([])
  const x = tower.tray + 0.045
  useFrame(() => {
    const p = phase('boitier')
    list.forEach((_, i) => {
      const m = refs.current[i]
      if (!m) return
      const k = span(p, 0.08 + (i / list.length) * 0.7, 0.08 + (i / list.length) * 0.7 + 0.18)
      m.position.x = x - (1 - k) * 2.6
      m.rotation.x = k * Math.PI * 4
    })
  })
  return (
    <group>
      {list.map(([y, z], i) => (
        <mesh key={i} ref={(m) => void (refs.current[i] = m)} geometry={cylinder(0.035, 0.035, 0.05, 6)} rotation={[0, 0, Math.PI / 2]} position={[x, y, z]} material={brass} />
      ))}
      {current && list.map(([y, z], i) => <Spot key={`s${i}`} at={[tower.tray + 0.05, y, z]} size={[0.06, 0.12, 0.12]} />)}
    </group>
  )
}

/** La boîte de la carte mère : on y pose la carte pour monter processeur, mémoire, SSD et ventirad. */
function Bench({ plan }: { plan: TowerPlan }) {
  const ref = useRef<THREE.Group>(null)
  const phase = usePhase()
  useFrame(() => {
    if (ref.current) ref.current.visible = phase('cpu') >= 0 && phase('carte') < 1
  })
  const [x, , z] = benchCenter(plan)
  const h = BENCH_TOP + 0.14
  return (
    <group ref={ref} visible={false}>
      <mesh geometry={roundedBox(plan.board.h + 0.3, h, plan.board.w + 0.3, 0.02)} position={[x, BENCH_TOP - h / 2, z]} material={cardboard} castShadow receiveShadow />
    </group>
  )
}

/** Carte mère et tout ce qu'on y pose dehors : couchée sur sa boîte, puis portée dans le boîtier à l'étape « carte ». */
function BoardRig({ plan, parts, sig, current }: { plan: TowerPlan; parts: BuildParts; sig: string; current: AssemblyStepId }) {
  const ref = useRef<THREE.Group>(null)
  const phase = usePhase()
  const C = boardCenter(plan)
  const B = benchCenter(plan)
  const lift: V3 = [B[0] - C[0], B[1] - C[1] + 1.6, B[2] - C[2]]
  const keys: Key[] = [
    { at: 0.22, off: [B[0] - C[0], B[1] - C[1], B[2] - C[2]], turn: BENCH_TURN },
    { at: 0.4, off: lift, turn: BENCH_TURN },
    { at: 0.62, off: [-plan.W / 2 - 1.9 - C[0], 0.25, 0], turn: [0, 0, 0] },
    { at: 0.8, off: [0, 0, 0], turn: [0, 0, 0] },
  ]
  useFrame(() => {
    const g = ref.current
    if (!g) return
    g.visible = phase('cpu') >= 0
    const { off, turn } = sample(keys, Math.max(0, phase('carte')))
    g.position.set(C[0] + off[0], C[1] + off[1], C[2] + off[2])
    g.rotation.set(turn[0], turn[1], turn[2])
  })
  // Repère de la carte : les pièces s'y placent par rapport à son centre.
  const local = (p: V3): V3 => [p[0] - C[0], p[1] - C[1], p[2] - C[2]]
  const { tray, board, cpu } = plan
  const face = tray - 0.03
  const ramZ = parts.ram.sticks === 4 ? [-0.147, -0.049, 0.049, 0.147] : [-0.049, 0.147]
  const aio = parts.cooler.type === 'aio'
  const out = (d: number): V3 => [-d, 0, 0]

  return (
    <group ref={ref} visible={false}>
      <Clickable kind="board">
        <Merge id={`asm.board.${sig}`}><MainBoard board={parts.board} plan={plan} /></Merge>
      </Clickable>
      <Socket parts={parts} at={local([face, cpu[1], cpu[2]])} />

      <Mover id="cpu" kind="cpu" base={local(plan.base.cpu)} keys={[{ at: 0.18, off: out(2.4) }, { at: 0.55, off: out(0.3) }, { at: 0.72, off: out(0.01) }, { at: 0.78, off: [0, 0, 0] }]}>
        <Merge id={`asm.cpu.${sig}`}><Processor cpu={parts.cpu} /></Merge>
      </Mover>
      {current === 'cpu' && <Spot at={local([face - 0.03, cpu[1], cpu[2]])} size={[0.05, 0.5, 0.5]} label={parts.cpu.socket} />}

      <Mover id="ram" kind="ram" base={local(plan.base.ram)} keys={[{ at: 0.12, off: out(2.2) }, { at: 0.5, off: out(0.3) }, { at: 0.65, off: out(0.3) }, { at: 0.82, off: [0, 0, 0] }]}>
        <Merge id={`asm.ram.${sig}`}><MemorySticks ram={parts.ram} /></Merge>
      </Mover>
      <Latches plan={plan} parts={parts} local={local} />
      {current === 'ram' &&
        ramZ.map((dz, i) => (
          <Spot key={dz} at={local([face - 0.05, plan.base.ram[1], plan.base.ram[2] + dz])} size={[0.06, 1.4, 0.06]} label={parts.ram.sticks === 2 ? (i === 0 ? 'A2' : 'B2') : undefined} />
        ))}

      <Mover
        id="ssd"
        kind="ssd"
        base={local(plan.base.ssd)}
        pivot={[0, 0, -0.39]}
        keys={[
          { at: 0.18, off: [-1.4, 0, 0.9], turn: [0, -0.52, 0] },
          { at: 0.42, off: [-0.02, 0, 0.18], turn: [0, -0.52, 0] },
          { at: 0.55, off: [0, 0, 0], turn: [0, -0.52, 0] },
          { at: 0.7, off: [0, 0, 0], turn: [0, 0, 0] },
        ]}
      >
        <Merge id={`asm.ssd.${sig}`}><SolidDrive ssd={parts.ssd} /></Merge>
      </Mover>
      <Mover id="ssd" base={local([face - 0.075, board.top - 1.55, board.back + 1.47])} keys={[{ at: 0.72, off: out(0.6), turn: [0, 0, Math.PI / 2] }, { at: 0.95, off: [0, 0, 0], turn: [Math.PI * 6, 0, Math.PI / 2] }]}>
        <mesh geometry={cylinder(0.035, 0.035, 0.03, 12)} material={brushed} />
      </Mover>
      {current === 'ssd' && <Spot at={local([face - 0.03, board.top - 1.55, board.back + 0.63])} size={[0.06, 0.26, 0.1]} label="M.2" />}

      {!aio && (
        <>
          {parts.cooler.type !== 'fourni' && <Paste at={local([plan.base.cpu[0] - 0.055, cpu[1], cpu[2]])} />}
          <Mover id="refroidissement" kind="cooler" base={local(plan.base.cooler)} keys={[{ at: 0.32, off: out(2.6) }, { at: 0.62, off: out(0.15) }, { at: 0.75, off: [0, 0, 0] }]}>
            <Merge id={`asm.air.${sig}`}><AirCooler cooler={parts.cooler} /></Merge>
          </Mover>
          {current === 'refroidissement' && <Spot at={local([tray - 0.05, board.top - 0.1, board.back + 1.62])} size={[0.08, 0.08, 0.16]} label="CPU_FAN" />}
        </>
      )}
    </group>
  )
}

/**
 * Levier (et plaque de maintien sauf en AM4) : s'ouvrent avant que le processeur arrive, se referment après.
 * Le cache plastique d'un socket LGA ou AM5 saute à la fermeture.
 */
function Socket({ parts, at }: { parts: BuildParts; at: V3 }) {
  const lever = useRef<THREE.Group>(null)
  const plate = useRef<THREE.Group>(null)
  const cover = useRef<THREE.Mesh>(null)
  const phase = usePhase()
  const pga = parts.cpu.socket === 'AM4'
  useFrame(() => {
    const p = phase('cpu')
    // Fermé avant et après l'étape, ouvert pendant que le processeur descend.
    const open = p < 0 || p >= 1 ? 0 : Math.min(span(p, 0.02, 0.16), 1 - span(p, 0.8, 0.95))
    if (lever.current) lever.current.rotation.z = open * 1.45
    if (plate.current) plate.current.rotation.z = -open * 1.7
    if (cover.current) {
      const off = p < 0 ? 0 : p >= 1 ? 1 : span(p, 0.9, 1)
      cover.current.visible = p < 1 || off < 1
      cover.current.position.set(-0.04 - off * 1.2, 0, 0.1 + off * 0.6)
    }
  })
  return (
    <group position={at}>
      {/* Levier sur le côté du socket, charnière en bas */}
      <group ref={lever} position={[-0.02, -0.3, -0.34]}>
        <mesh geometry={roundedBox(0.025, 0.6, 0.025, 0.01, 1)} position={[0, 0.3, 0]} material={steel(false)} />
      </group>
      {!pga && (
        <group ref={plate} position={[-0.04, 0.27, 0]}>
          {[
            [0, -0.02, 0, 0.04, 0.54],
            [0, -0.52, 0, 0.04, 0.54],
            [0, -0.27, -0.25, 0.5, 0.04],
            [0, -0.27, 0.25, 0.5, 0.04],
          ].map(([x, y, z, h, w], i) => (
            <mesh key={i} geometry={roundedBox(0.015, h!, w!, 0.005, 1)} position={[x!, y!, z!]} material={brushed} />
          ))}
          <mesh ref={cover} geometry={roundedBox(0.03, 0.4, 0.4, 0.01, 1)} position={[-0.04, -0.27, 0]} material={chip} />
        </group>
      )}
    </group>
  )
}

/** Loquets des emplacements mémoire : ouverts avant la barrette, refermés quand elle touche le fond. */
function Latches({ plan, parts, local }: { plan: TowerPlan; parts: BuildParts; local: (p: V3) => V3 }) {
  const refs = useRef<(THREE.Group | null)[]>([])
  const phase = usePhase()
  const zs = parts.ram.sticks === 4 ? [-0.147, -0.049, 0.049, 0.147] : [-0.049, 0.147]
  const [, y, z] = plan.base.ram
  const white = parts.board.look === 'blanc'
  useFrame(() => {
    const p = phase('ram')
    const shut = p < 0 ? 1 : p >= 1 ? 1 : span(p, 0.8, 0.9)
    // Avant l'étape, les loquets sont ouverts : les barrettes ne sont pas encore là.
    const angle = p < 0 ? 0.6 : (1 - shut) * 0.6
    refs.current.forEach((g, i) => {
      if (g) g.rotation.z = (i % 2 ? -1 : 1) * angle
    })
  })
  return (
    <group>
      {zs.flatMap((dz, i) =>
        [1, -1].map((s, j) => (
          <group key={`${dz}${s}`} ref={(g) => void (refs.current[i * 2 + j] = g)} position={local([plan.tray - 0.04, y + s * 0.7, z + dz])}>
            <mesh geometry={roundedBox(0.12, 0.08, 0.06, 0.01, 1)} position={[-0.06, s * 0.04, 0]} material={shell(white)} />
          </group>
        )),
      )}
    </group>
  )
}

/** Noisette de pâte thermique, posée avant le ventirad quand elle n'est pas déjà dessous. */
function Paste({ at }: { at: V3 }) {
  const ref = useRef<THREE.Mesh>(null)
  const phase = usePhase()
  useFrame(() => {
    const m = ref.current
    if (!m) return
    const p = phase('refroidissement')
    m.visible = p >= 0
    const k = p >= 1 ? 1 : span(p, 0.05, 0.25)
    // Écrasée par la base du ventirad à la fin.
    const flat = p >= 1 ? 1 : span(p, 0.65, 0.75)
    m.scale.set(0.3 * (1 - flat) + 0.05, (0.6 + flat * 2.2) * k + 0.001, (0.6 + flat * 2.2) * k + 0.001)
  })
  return <mesh ref={ref} geometry={cylinder(0.05, 0.05, 0.04, 16)} rotation={[0, 0, Math.PI / 2]} position={at} material={paste} visible={false} />
}

/** Cache des prises arrière, clipsé de l'intérieur avant la carte. */
function IoShield({ plan, current }: { plan: TowerPlan; current: boolean }) {
  const at: V3 = [plan.tray - 0.26, plan.board.top - 0.98, -plan.D / 2 + 0.06]
  return (
    <>
      <Mover id="carte" base={at} keys={[{ at: 0, off: [-2.8, 0.2, 1.2] }, { at: 0.18, off: [0, 0, 0.3] }, { at: 0.24, off: [0, 0, 0] }]}>
        <mesh geometry={roundedBox(0.48, 1.74, 0.02, 0.01, 1)} material={brushed} />
      </Mover>
      {current && <Spot at={at} size={[0.5, 1.8, 0.04]} label={t('spot.ioShield')} />}
    </>
  )
}

/** Vis de la carte mère : une par entretoise, posées en croix à la fin de l'étape. */
function BoardScrews({ plan, parts }: { plan: TowerPlan; parts: BuildParts }) {
  const list = holes(plan, parts.board.size)
  const order = useMemo(() => crossOrder(list.length), [list.length])
  return (
    <group>
      {list.map(([y, z], i) => {
        const at = 0.82 + (order.indexOf(i) / list.length) * 0.15
        return (
          <Mover key={i} id="carte" base={[plan.tray - 0.035, y, z]} keys={[{ at, off: [-0.5, 0, 0], turn: [0, 0, Math.PI / 2] }, { at: at + 0.05, off: [0, 0, 0], turn: [Math.PI * 4, 0, Math.PI / 2] }]}>
            <mesh geometry={cylinder(0.04, 0.04, 0.02, 12)} material={brushed} />
          </Mover>
        )
      })}
    </group>
  )
}

/** Ordre de serrage en croix : coins opposés d'abord, puis le reste. */
function crossOrder(n: number): number[] {
  const first = [0, n - 1, n === 9 ? 2 : 1, n === 9 ? 6 : n - 2]
  return [...first, ...Array.from({ length: n }, (_, i) => i).filter((i) => !first.includes(i))]
}

/** Quatre vis à l'arrière, aux coins de l'alimentation. */
function PsuScrews({ plan, current }: { plan: TowerPlan; current: boolean }) {
  const [x, y] = plan.base.psu
  const z = -plan.D / 2 - 0.01
  const spots: V3[] = [
    [x - 0.6, y + 0.3, z],
    [x + 0.6, y + 0.3, z],
    [x + 0.6, y - 0.3, z],
    [x - 0.6, y - 0.3, z],
  ]
  return (
    <group>
      {spots.map((p, i) => (
        <Mover key={i} id="alim" base={p} keys={[{ at: 0.75 + i * 0.05, off: [0, 0, -0.5], turn: [Math.PI / 2, 0, 0] }, { at: 0.8 + i * 0.05, off: [0, 0, 0], turn: [Math.PI / 2, Math.PI * 4, 0] }]}>
          <mesh geometry={cylinder(0.04, 0.04, 0.02, 12)} material={brushed} />
        </Mover>
      ))}
      {current && <Spot at={[x, y, z + 0.02]} size={[1.55, 0.8, 0.04]} label={t('spot.screws4')} />}
    </group>
  )
}

/** Caches de slot retirés, carte poussée dans la prise PCI Express, plaque vissée. */
function Graphics({ plan, parts, sig, current }: { plan: TowerPlan; parts: BuildParts; sig: string; current: boolean }) {
  const covers = coversFor(plan, parts.gpu)
  const z = -plan.D / 2 + 0.05
  const { board, tray } = plan
  return (
    <group>
      {covers.map((i, j) => (
        <Mover key={i} id="gpu" base={[-0.02, slotY(plan, i), z]} gone keys={[{ at: 0.04 + j * 0.05, off: [0, 0, -0.02] }, { at: 0.2 + j * 0.05, off: [-2.6, 0.4, -0.8], turn: [0, 0.8, 0] }]}>
          <mesh geometry={roundedBox(1.22, 0.2, 0.03, 0.01)} material={brushed} />
        </Mover>
      ))}
      <Mover id="gpu" kind="gpu" base={plan.base.gpu} keys={[{ at: 0.25, off: [-3.2, 0.1, 0] }, { at: 0.55, off: [-0.7, 0, 0] }, { at: 0.62, off: [-0.7, 0, 0] }, { at: 0.8, off: [0, 0, 0] }]}>
        <Merge id={`asm.gpu.${sig}`}><GraphicsCard gpu={parts.gpu} /></Merge>
      </Mover>
      {covers.slice(0, Math.max(1, covers.length - 1)).map((i, j) => (
        <Mover key={`v${i}`} id="gpu" base={[tray - 0.14, slotY(plan, i) + 0.06, z - 0.03]} keys={[{ at: 0.85 + j * 0.06, off: [0, 0, -0.45], turn: [Math.PI / 2, 0, 0] }, { at: 0.9 + j * 0.06, off: [0, 0, 0], turn: [Math.PI / 2, Math.PI * 4, 0] }]}>
          <mesh geometry={cylinder(0.04, 0.04, 0.02, 12)} material={brushed} />
        </Mover>
      ))}
      {current && (
        <>
          <Spot at={[tray - 0.08, board.top - 1.8, board.back + 0.9]} size={[0.12, 0.12, 1.2]} label="PCIe x16" />
          <Spot at={[-0.02, (slotY(plan, covers[0]!) + slotY(plan, covers.at(-1)!)) / 2, z]} size={[1.26, 0.26 * covers.length, 0.05]} label={t('spot.covers')} />
        </>
      )}
    </group>
  )
}

/** Câble qui se déroule le long de son trajet, sa prise au bout. */
function Cable({ id, path, from, to, white, thick = 0.032 }: { id: AssemblyStepId; path: V3[]; from: number; to: number; white: boolean; thick?: number }) {
  const phase = usePhase()
  const head = useRef<THREE.Mesh>(null)
  const { geometry, curve } = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(...p)))
    return { curve, geometry: new THREE.TubeGeometry(curve, 40, thick, 8, false) }
  }, [path, thick])
  useEffect(() => () => geometry.dispose(), [geometry])
  const total = geometry.index?.count ?? 0
  const mesh = useRef<THREE.Mesh>(null)
  const tmp = useMemo(() => new THREE.Vector3(), [])
  useFrame(() => {
    const p = phase(id)
    const k = p < 0 ? 0 : p >= 1 ? 1 : span(p, from, to)
    if (mesh.current) mesh.current.visible = k > 0
    // Le tube est rangé tronçon par tronçon le long du trajet : en dessiner une part, c'est le dérouler.
    geometry.setDrawRange(0, Math.floor((total / 6) * k) * 6)
    if (head.current) {
      head.current.visible = k > 0
      curve.getPoint(Math.max(0.001, k), tmp)
      head.current.position.copy(tmp)
    }
  })
  return (
    <group>
      <mesh ref={mesh} geometry={geometry} material={white ? shell(true) : rubber} visible={false} />
      <mesh ref={head} geometry={roundedBox(thick * 4, thick * 4, thick * 5, 0.01, 1)} material={chip} visible={false} />
    </group>
  )
}

/** 24 broches, processeur 8 broches, carte graphique. */
function PowerCables({ plan, parts, white, current }: { plan: TowerPlan; parts: BuildParts; white: boolean; current: boolean }) {
  const { tray, board } = plan
  const front = board.back + board.w
  const gpu = plan.discrete ? gpuCables(plan, parts.gpu) : []
  const paths = useMemo(() => {
    const atx: V3[] = [
      [tray + 0.2, board.top - 1.45, front + 0.22],
      [tray + 0.0, board.top - 1.3, front + 0.22],
      [tray - 0.2, board.top - 1.18, front + 0.05],
      [tray - 0.15, board.top - 1.15, front - 0.09],
    ]
    const eps: V3[] = [
      [tray + 0.2, board.top + 0.2, board.back + 1.5],
      [tray + 0.0, board.top + 0.22, board.back + 1.7],
      [tray - 0.16, board.top + 0.05, board.back + 1.95],
      [tray - 0.1, board.top - 0.09, board.back + 1.95],
    ]
    return { atx, eps }
  }, [tray, board, front])
  const g = gpu.length > 0
  return (
    <group>
      <Cable id="cables" path={paths.atx} from={0.05} to={g ? 0.33 : 0.5} white={white} thick={0.06} />
      <Cable id="cables" path={paths.eps} from={g ? 0.36 : 0.55} to={g ? 0.62 : 0.95} white={white} thick={0.04} />
      {gpu.map((path, i) => (
        <Cable key={i} id="cables" path={path} from={0.66 + i * 0.1} to={0.86 + i * 0.1} white={white} thick={0.034} />
      ))}
      {current && (
        <>
          <Spot at={[tray - 0.07, board.top - 1.15, front - 0.09]} size={[0.16, 0.58, 0.13]} label={t('spot.pin24')} />
          <Spot at={[tray - 0.05, board.top - 0.09, board.back + 1.95]} size={[0.12, 0.12, 0.25]} label={t('spot.cpu8')} />
          {g && <Spot at={gpu[0]!.at(-1)!} size={[0.16, 0.16, 0.25 * gpu.length + 0.05]} label={gpu.length > 1 ? `PCIe ×${gpu.length}` : 'PCIe'} />}
        </>
      )}
    </group>
  )
}

/** Façade, USB, son : les petits câbles du bas de la carte. */
function FrontCables({ plan, white, current }: { plan: TowerPlan; white: boolean; current: boolean }) {
  const { tray, board, shroud } = plan
  const low = board.y - board.h / 2 + 0.12
  const headers = useMemo(
    () => [
      { z: board.back + 0.5, label: 'HD_AUDIO' },
      { z: board.back + 0.92, label: 'USB 2' },
      { z: board.back + 1.34, label: 'CHA_FAN' },
      { z: board.back + 1.76, label: 'F_PANEL' },
    ],
    [board],
  )
  const usb3: V3 = [tray - 0.07, board.top - 1.7, board.back + board.w - 0.09]
  const paths = useMemo(
    () => [
      ...headers.map(({ z }): V3[] => [
        [tray + 0.15, shroud + 0.05, z + 0.3],
        [tray - 0.1, shroud + 0.1, z + 0.1],
        [tray - 0.12, low - 0.05, z],
        [tray - 0.1, low, z],
      ]),
      [
        [tray + 0.2, usb3[1] - 0.3, usb3[2] + 0.3],
        [tray - 0.05, usb3[1] - 0.1, usb3[2] + 0.25],
        [tray - 0.15, usb3[1], usb3[2] + 0.05],
        usb3,
      ] as V3[],
    ],
    [headers, tray, shroud, low, usb3],
  )
  return (
    <group>
      {paths.map((path, i) => (
        <Cable key={i} id="facade" path={path} from={0.08 + i * 0.17} to={0.22 + i * 0.17} white={white} thick={0.02} />
      ))}
      {current && (
        <>
          {headers.map(({ z, label }) => (
            <Spot key={label} at={[tray - 0.06, low, z]} size={[0.1, 0.12, 0.18]} label={label} />
          ))}
          <Spot at={usb3} size={[0.12, 0.14, 0.12]} label="USB 3" />
        </>
      )}
    </group>
  )
}

/** Derrière le fond de carte mère : les faisceaux, attachés un par un. */
function Tidy({ plan, white }: { plan: TowerPlan; white: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const straps = useRef<(THREE.Mesh | null)[]>([])
  const phase = usePhase()
  const x = plan.tray + 0.22
  const front = plan.board.back + plan.board.w + 0.2
  const ys = [plan.shroud + 0.4, plan.H * 0.45, plan.H * 0.62, plan.board.top - 0.2]
  const bundle = useMemo<V3[]>(() => [[x, plan.shroud + 0.1, front], [x, plan.H * 0.5, front - 0.05], [x, plan.board.top, front - 0.4], [x, plan.board.top + 0.15, plan.board.back + 1.5]], [x, plan, front])
  useFrame(() => {
    const p = phase('rangement')
    if (ref.current) ref.current.visible = p >= 0
    straps.current.forEach((m, i) => {
      if (!m) return
      const k = p >= 1 ? 1 : span(p, 0.15 + i * 0.18, 0.3 + i * 0.18)
      m.visible = k > 0
      m.scale.setScalar(0.4 + 0.6 * k)
    })
  })
  const tubes = useMemo(() => [0, 1, 2].map((i) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(bundle.map(([bx, by, bz]) => new THREE.Vector3(bx + (i - 1) * 0.05, by, bz + (i - 1) * 0.04))), 32, 0.03, 6, false)), [bundle])
  useEffect(() => () => tubes.forEach((t) => t.dispose()), [tubes])
  return (
    <group ref={ref} visible={false}>
      {tubes.map((t, i) => (
        <mesh key={i} geometry={t} material={white ? shell(true) : rubber} />
      ))}
      {ys.slice(0, 3).map((y, i) => (
        <mesh key={y} ref={(m) => void (straps.current[i] = m)} geometry={torus(0.11, 0.015, 16)} rotation={[Math.PI / 2, 0, 0]} position={[x, y, front - (i === 2 ? 0.1 : 0.03)]} material={gold} />
      ))}
    </group>
  )
}

/** Le tour des vérifications : chaque point s'allume à son tour. */
function Checks({ plan, parts }: { plan: TowerPlan; parts: BuildParts }) {
  const { tray, board, base, D } = plan
  const gpu = plan.discrete ? gpuCables(plan, parts.gpu) : []
  const list: { at: V3; size: V3; label: string }[] = [
    { at: [tray - 0.07, board.top - 1.15, board.back + board.w - 0.09], size: [0.16, 0.58, 0.13], label: t('spot.pin24') },
    { at: [tray - 0.05, board.top - 0.09, board.back + 1.95], size: [0.12, 0.12, 0.25], label: t('spot.cpu8') },
    ...(gpu.length ? [{ at: gpu[0]!.at(-1)!, size: [0.16, 0.16, 0.3] as V3, label: 'PCIe' }] : []),
    { at: [tray - 0.08, base.ram[1], base.ram[2] + 0.05], size: [0.08, 1.45, 0.3], label: t('spot.memory') },
    { at: [base.cooler[0] - 0.05, plan.cpu[1], plan.cpu[2]], size: [0.1, 0.6, 0.6], label: t('spot.cooling') },
    plan.discrete
      ? { at: [base.gpu[0], base.gpu[1], -D / 2], size: [1.2, 0.3, 0.05], label: t('spot.screenHere') }
      : { at: [tray - 0.24, board.top - 0.98, -D / 2], size: [0.4, 1.6, 0.05], label: t('spot.screenHere') },
    { at: [base.psu[0], base.psu[1], -D / 2 - 0.02], size: [0.5, 0.4, 0.05], label: t('spot.switch') },
  ]
  const phase = usePhase()
  const [shown, setShown] = useState(0)
  // React ne rend qu'au changement de point, pas à chaque image.
  useFrame(() => {
    const next = Math.min(list.length - 1, Math.floor(Math.max(0, phase('verifs')) * list.length))
    if (next !== shown) setShown(next)
  })
  const item = list[shown]!
  return <Spot key={shown} at={item.at} size={item.size} label={item.label} />
}

/**
 * Cadre la caméra sur l'étape, en tenant compte du panneau qui couvre une partie de l'écran.
 * Même calcul que la caméra normale (`rig.tsx`), qui se met en retrait pendant le montage.
 */
function AssemblyCamera({ layout, id, parts }: { layout: SceneLayout; id: AssemblyStepId; parts: BuildParts }) {
  const controls = useThree((s) => s.controls) as CameraControls | null
  const { width, height } = useThree((s) => s.size)
  const { left, bottom } = useWorkspace((s) => s.insets)
  const run = useAssembly((s) => s.run)
  useEffect(() => {
    if (!controls) return
    const { target, from, radius } = shotOf(id, layout.tower, parts)
    const half = Math.tan((FOV * Math.PI) / 360)
    const w = Math.max(240, width - left) / height
    const h = Math.max(140, height - bottom - 60) / height
    const distance = (radius / Math.min(h, w) / half) * 1.08
    const c = Math.cos(layout.pc.turn)
    const s = Math.sin(layout.pc.turn)
    const dir = new THREE.Vector3(from[0] * c + from[2] * s, from[1], -from[0] * s + from[2] * c).normalize().multiplyScalar(distance)
    const [tx, ty, tz] = fromTower(layout, target)
    void controls.setLookAt(tx + dir.x, Math.max(ty + dir.y, -5.6), tz + dir.z, tx, ty, tz, !calm)
  }, [controls, id, layout, parts, width, height, left, bottom, run])
  return null
}
