import { Environment, Lightformer } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Gear } from '../core/model'
import { useComfort } from '../state/comfort'
import { useWorkspace } from '../state/workspace'
import { ease } from './hotspot'
import { FLOOR, type SceneLayout } from './layout'
import { Living } from './living'
import { aluminium, animateGlow, brushed, netting, rubber, shell, shellDeep, shellSoft, solid, steel } from './materials'
import { mood, paintRoom } from './palette'
import { cylinder, plane, roundedBox, slab, tube } from './shapes'
import { meshTexture, windowLight, woodTexture } from './textures'

/** Lumière du matin ou du soir, et la pièce autour. Tout passe de l'un à l'autre en douceur. */
export function Room({ simple, calm }: { simple: boolean; calm: boolean }) {
  const night = useWorkspace((s) => s.night)
  const glow = useWorkspace((s) => s.glow)
  const style = useComfort((s) => s.room)
  const scene = useThree((s) => s.scene)
  const sun = useRef<THREE.DirectionalLight>(null)
  const pane = useRef<THREE.SpotLight>(null)
  const fill = useRef<THREE.HemisphereLight>(null)
  const started = useRef(false)
  const gobo = useMemo(() => windowLight(), [])
  const background = useMemo(() => new THREE.Color(), [])

  useEffect(() => {
    scene.background = background
    return () => {
      scene.background = null
    }
  }, [scene, background])

  useFrame((state, dt) => {
    const goal = night ? 1 : 0
    mood.night = started.current ? mood.night + (goal - mood.night) * ease(dt, 2.6) : goal
    const n = mood.night
    paintRoom(style, n, started.current ? ease(dt, 4) : 1, background)
    started.current = true
    if (sun.current) sun.current.intensity = 1.35 * (1 - n) + 0.12 * n
    if (pane.current) {
      pane.current.intensity = 3.4 * (1 - n) + 0.5 * n
      pane.current.color.lerpColors(MORNING, MOON, n)
    }
    if (fill.current) fill.current.intensity = 0.75 * (1 - n) + 0.26 * n
    scene.environmentIntensity = 0.7 * (1 - n) + 0.26 * n
    animateGlow(glow, n, state.clock.elapsedTime)
  })

  return (
    <>
      <Living simple={simple} calm={calm} />

      <hemisphereLight ref={fill} args={['#ffffff', '#dcd5c8', 0.55]} />
      <directionalLight
        ref={sun}
        position={[-9, 16, 13]}
        intensity={1.35}
        color="#fffaf1"
        castShadow
        shadow-mapSize={simple ? [1024, 1024] : [2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.035}
        shadow-radius={7}
        shadow-blurSamples={simple ? 8 : 16}
      >
        <orthographicCamera attach="shadow-camera" args={[-16, 16, 12, -14, 1, 60]} />
      </directionalLight>
      {/* Le soleil entre par la fenêtre de gauche et dessine ses carreaux sur le bureau. */}
      <spotLight ref={pane} position={[-50, 13.5, 22.2]} angle={0.34} penumbra={0.35} decay={0} intensity={3.4} color="#ffe9c4" map={gobo} castShadow={!simple} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.05} shadow-camera-near={20}>
        <object3D attach="target" position={[4, -1.5, -2]} />
      </spotLight>

      <Environment resolution={256} frames={1}>
        <color attach="background" args={['#d9d6cf']} />
        <Lightformer form="rect" intensity={2.6} color="#fffaf2" position={[-8, 5, 4]} rotation={[0, Math.PI / 2.6, 0]} scale={[9, 7, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#ffffff" position={[0, 9, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[12, 5, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#e8f2ee" position={[9, 2, 5]} rotation={[0, -Math.PI / 2.4, 0]} scale={[5, 8, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#cfc6b6" position={[0, -6, 2]} rotation={[-Math.PI / 2, 0, 0]} scale={[16, 12, 1]} />
      </Environment>
    </>
  )
}

const MORNING = new THREE.Color('#ffe6bd')
const MOON = new THREE.Color('#9db4ff')

/** Bureau : plateau, pieds fixes ou colonnes motorisées. Dessus à y = 0. */
export function Desk({ gear, layout }: { gear: Gear | undefined; layout: SceneLayout }) {
  const { deskW: w, deskD: d } = layout
  const whiteFrame = !gear || gear.look !== 'noir'
  const top = gear?.shape.wood
    ? solid('desk-wood', { color: '#ffffff', roughness: 0.55, map: woodTexture('clair'), clearcoat: 0.12 })
    : solid('desk-white', { color: '#d9d6cd', roughness: 0.5, clearcoat: 0.15 })
  const leg = gear?.look === 'neutre' ? shell(false) : shell(whiteFrame)
  const height = -FLOOR - 0.25
  return (
    <group>
      <mesh geometry={slab(w, d, 0.25, 0.18, 0.03)} position={[0, -0.25, 0]} material={top} castShadow receiveShadow />
      {gear?.shape.standing
        ? [-1, 1].map((s) => (
            <group key={s} position={[s * (w / 2 - 1.9), 0, 0]}>
              <mesh geometry={roundedBox(0.75, height * 0.52, 0.55, 0.06)} position={[0, -0.25 - height * 0.26, 0]} material={leg} castShadow />
              <mesh geometry={roundedBox(0.6, height * 0.55, 0.42, 0.06)} position={[0, -0.25 - height * 0.7, 0]} material={leg} castShadow />
              <mesh geometry={roundedBox(0.8, 0.22, d - 0.7, 0.08)} position={[0, FLOOR + 0.2, 0]} material={leg} castShadow />
              <mesh geometry={roundedBox(0.7, 0.16, d - 1.2, 0.04)} position={[0, -0.34, 0]} material={leg} castShadow />
            </group>
          ))
        : [-1, 1].flatMap((sx) =>
            [-1, 1].map((sz) => <mesh key={`${sx}${sz}`} geometry={roundedBox(0.38, height, 0.38, 0.08)} position={[sx * (w / 2 - 0.5), -0.25 - height / 2, sz * (d / 2 - 0.5)]} material={leg} castShadow />),
          )}
      <mesh geometry={roundedBox(w - 3.2, 0.22, 0.4, 0.05)} position={[0, -0.4, -d / 2 + 1.2]} material={leg} castShadow />
      {gear?.shape.standing && <mesh geometry={roundedBox(1.1, 0.14, 0.4, 0.05)} position={[w / 2 - 2.2, -0.31, d / 2 - 0.22]} material={shellDeep(whiteFrame)} />}
    </group>
  )
}

/** Petit meuble pour la tour quand l'écran prend tout le bureau. */
export function SideStand({ layout }: { layout: SceneLayout }) {
  const [x, y, z] = layout.pc.pos
  const h = y - FLOOR
  return (
    <group position={[x, FLOOR, z]}>
      <mesh geometry={roundedBox(4.4, h, 5.4, 0.1)} position={[0, h / 2 - 0.005, 0]} material={solid('stand', { color: '#d9d6cd', roughness: 0.55 })} castShadow receiveShadow />
      {[0.3, 0.64].map((t) => (
        <mesh key={t} geometry={roundedBox(4.1, 0.04, 0.04, 0.01)} position={[0, h * t, 2.71]} material={shellDeep(true)} />
      ))}
    </group>
  )
}

/** Chaise. Origine au sol, tournée vers -z. */
export function Chair({ gear }: { gear: Gear }) {
  const white = gear.look === 'blanc'
  const mesh = gear.shape.mesh
  const cloth = solid(`seat:${white}`, white ? { color: '#d8d6cf', roughness: 0.92 } : { color: '#2a2d30', roughness: 0.94 })
  const net = netting(white ? '#cfcdc6' : '#25282b', meshTexture(), [22, 26])
  const seatY = 4.7
  return (
    <group>
      {/* Piètement cinq branches */}
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2
        return (
          <group key={i} rotation={[0, a, 0]}>
            <mesh geometry={tube([[0, 0.86, 0], [0.9, 0.8, 0], [2.6, 0.62, 0]], 0.16, 24)} material={mesh ? aluminium : shell(false)} castShadow />
            <mesh geometry={cylinder(0.26, 0.26, 0.2, 28)} rotation={[Math.PI / 2, 0, 0]} position={[2.6, 0.28, 0.14]} material={rubber} castShadow />
            <mesh geometry={cylinder(0.26, 0.26, 0.2, 28)} rotation={[Math.PI / 2, 0, 0]} position={[2.6, 0.28, -0.14]} material={rubber} castShadow />
          </group>
        )
      })}
      <mesh geometry={cylinder(0.22, 0.28, 2.4, 32)} position={[0, 2, 0]} material={brushed} castShadow />
      <mesh geometry={cylinder(0.14, 0.14, 1.6, 32)} position={[0, 3.5, 0]} material={aluminium} castShadow />
      <mesh geometry={roundedBox(1.9, 0.4, 1.9, 0.15)} position={[0, 4.25, 0.1]} material={shellDeep(false)} castShadow />
      {/* Assise */}
      <mesh geometry={roundedBox(5, 0.75, 4.8, 0.34, 5)} position={[0, seatY + 0.1, -0.1]} material={cloth} castShadow receiveShadow />
      {!mesh && [-1, 1].map((s) => <mesh key={s} geometry={roundedBox(0.8, 1, 4.2, 0.36, 5)} position={[s * 2.25, seatY + 0.35, -0.1]} material={cloth} castShadow />)}
      {/* Dossier */}
      <group position={[0, seatY + 0.5, 2.2]} rotation={[-0.16, 0, 0]}>
        {mesh ? (
          <>
            <mesh geometry={plane(4.2, 5)} position={[0, 2.9, -0.06]} material={net} castShadow />
            <mesh geometry={tube([[-2.1, 0.4, 0], [-2.2, 2.9, -0.16], [-1.8, 5.3, 0.02], [0, 5.6, 0.06], [1.8, 5.3, 0.02], [2.2, 2.9, -0.16], [2.1, 0.4, 0], [0, 0.15, 0.06], [-2.1, 0.4, 0]], 0.17, 120)} material={shell(white)} castShadow />
            <mesh geometry={tube([[0, 0.2, 0.2], [0, 2.4, 0.5], [0, 4.6, 0.26]], 0.2, 40)} material={shellSoft(white)} castShadow />
            <mesh geometry={roundedBox(3, 0.9, 0.3, 0.14, 4)} position={[0, 1.5, 0.12]} material={shellSoft(white)} castShadow />
            <mesh geometry={roundedBox(2.3, 1, 0.4, 0.2, 4)} position={[0, 6.4, 0.02]} material={cloth} castShadow />
          </>
        ) : (
          <>
            <mesh geometry={roundedBox(4.3, 6.8, 0.7, 0.34, 5)} position={[0, 3.3, 0]} material={cloth} castShadow receiveShadow />
            {[-1, 1].map((s) => (
              <mesh key={s} geometry={roundedBox(0.75, 4.6, 1.1, 0.36, 5)} position={[s * 2.1, 2.9, -0.2]} material={cloth} castShadow />
            ))}
            <mesh geometry={roundedBox(2.6, 1, 0.5, 0.24, 4)} position={[0, 5.9, -0.45]} material={shellSoft(white)} castShadow />
            <mesh geometry={roundedBox(2.9, 1.1, 0.5, 0.24, 4)} position={[0, 1.2, -0.45]} material={shellSoft(white)} castShadow />
          </>
        )}
      </group>
      {/* Accoudoirs */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 2.75, seatY, 0.1]}>
          <mesh geometry={roundedBox(0.22, 2, 0.5, 0.08)} position={[0, 0.95, 0]} material={shell(white && !!mesh)} castShadow />
          <mesh geometry={roundedBox(0.8, 0.26, 2.4, 0.13, 4)} position={[0, 2.05, -0.2]} material={rubber} castShadow />
        </group>
      ))}
      <mesh geometry={cylinder(0.05, 0.05, 1.1, 16)} rotation={[0, 0, Math.PI / 2]} position={[1.4, 4.2, 0.4]} material={steel(false)} />
    </group>
  )
}
