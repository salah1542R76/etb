import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Gear } from '../core/model'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { ease } from './hotspot'
import type { ScreenPlan } from './layout'
import { aluminium, diffuserMaterial, rubber, shell, shellDeep, shellSoft, solid, steel } from './materials'
import { bentPanel, cylinder, plane, roundedBox, slab, torus, tube } from './shapes'
import { getSim } from './simhost'
import { Tag } from './labels'
import { TIKWAVE_URL, tikwaveAd } from './tikwave'
import { t } from '../i18n'
import { useLang } from '../i18n/react'

const RADIUS = 15

/** Dalle d'écran, avec son pied ou sans quand un bras la porte. */
export function Monitor({ gear, plan, stand }: { gear: Gear; plan: ScreenPlan; stand: boolean }) {
  const { w, h, curved } = plan
  const white = gear.look === 'blanc'
  const night = useWorkspace((s) => s.night)
  const material = useMemo(() => new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveIntensity: 0.9, roughness: 0.25 }), [])
  // Hors partie, l'écran montre l'encart TikWave ; ses textures sont gardées en cache, pas à libérer ici.
  // L'encart est dessiné dans la langue de l'interface.
  const lang = useLang()
  const day = useMemo(() => tikwaveAd(false, w / h), [w, h, lang])
  const dark = useMemo(() => tikwaveAd(true, w / h), [w, h, lang])
  // Un jeu choisi : l'écran montre la mini-simulation, redessinée à chaque image produite.
  const onScreen = useWorkspace((s) => s.focus === 'ecran')
  const chosen = usePlay((s) => s.game !== null)
  const playing = onScreen && chosen
  const simTexture = useMemo(() => {
    const sim = getSim()
    sim.resize(w / h)
    const t = new THREE.CanvasTexture(sim.canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [w, h])
  useEffect(() => () => simTexture.dispose(), [simTexture])
  const seen = useRef(-1)
  material.emissiveMap = playing ? simTexture : night ? dark : day

  useFrame((_, dt) => {
    const goal = playing ? 1.05 : night ? 1.15 : 0.82
    material.emissiveIntensity += (goal - material.emissiveIntensity) * ease(dt, 4)
    if (playing && getSim().version !== seen.current) {
      seen.current = getSim().version
      simTexture.needsUpdate = true
    }
  })

  const glassGeometry = useMemo(() => {
    if (!curved) return plane(w - 0.1, h - 0.14)
    const g = new THREE.PlaneGeometry(w - 0.1, h - 0.14, 64, 1)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i) / RADIUS
      pos.setXYZ(i, Math.sin(a) * RADIUS, pos.getY(i), RADIUS - Math.cos(a) * RADIUS)
    }
    g.computeVertexNormals()
    return g
  }, [w, h, curved])

  // Seul l'écran courbe fabrique sa vitre sur mesure : on la libère quand elle change.
  useEffect(() => () => (curved ? glassGeometry.dispose() : undefined), [glassGeometry, curved])
  useEffect(() => () => material.dispose(), [material])

  return (
    <group>
      <mesh geometry={curved ? bentPanel(w, h, 0.14, RADIUS) : roundedBox(w, h, 0.14, 0.06)} material={shell(white)} castShadow receiveShadow />
      <mesh geometry={glassGeometry} position={[0, 0.015, curved ? 0.08 : 0.073]} material={material} />
      {/* Bloc arrière */}
      <mesh geometry={roundedBox(Math.min(w * 0.46, 3), h * 0.5, 0.28, 0.1)} position={[0, 0, -0.16 + (curved ? 0.02 : 0)]} material={shellSoft(white)} castShadow />
      {/* Écran regardé de près, sans partie : le lien de l'encart, à toucher exprès plutôt que tout l'écran. */}
      {onScreen && !chosen && (
        <Tag at={[0, -h / 2 - 0.3, 0.2]} href={TIKWAVE_URL} strong>
          {t('tikwave.getOn')}
        </Tag>
      )}
      {stand && (
        <group position={[0, -plan.y, 0]}>
          <mesh geometry={roundedBox(0.34, plan.y + 0.1, 0.16, 0.07)} position={[0, plan.y / 2 + 0.05, -0.42]} material={shell(white)} castShadow />
          <mesh geometry={slab(Math.min(2.9, w * 0.42), 1.75, 0.09, 0.2, 0.02)} position={[0, 0, -0.1]} material={shell(white)} castShadow receiveShadow />
        </group>
      )}
    </group>
  )
}

/** Bras articulé, pincé au bord arrière du bureau. Origine : le centre de l'écran. */
export function ScreenArm({ gear, plan, deskD }: { gear: Gear; plan: ScreenPlan; deskD: number }) {
  const white = gear.look === 'blanc'
  const m = shell(white)
  const edge = -deskD / 2 - plan.z
  const z = edge + 0.25
  const y = -plan.y
  return (
    <group>
      <mesh geometry={roundedBox(0.95, 0.95, 0.06, 0.06)} position={[0, 0, -0.32]} material={steel(white)} castShadow />
      <mesh geometry={cylinder(0.17, 0.17, 0.3, 32)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.45]} material={m} castShadow />
      <mesh geometry={tube([[0, 0, -0.55], [0.5, -0.1, (z - 0.55) / 2], [0.1, -0.45, z]], 0.13, 40)} material={m} castShadow />
      <mesh geometry={cylinder(0.16, 0.2, plan.y - 0.35, 32)} position={[0.1, (y - 0.35) / 2, z]} material={m} castShadow />
      <mesh geometry={slab(0.95, 0.75, 0.1, 0.14)} position={[0.1, y, z]} material={steel(white)} castShadow />
      {/* Pince en C : mâchoire derrière le bord, plaque dessous, vis à molette. Le plateau fait 0,25 d'épaisseur. */}
      <mesh geometry={roundedBox(0.95, 0.52, 0.07, 0.03)} position={[0.1, y - 0.15, edge - 0.04]} material={steel(white)} castShadow />
      <mesh geometry={roundedBox(0.95, 0.08, 0.62, 0.03)} position={[0.1, y - 0.37, edge + 0.27]} material={steel(white)} castShadow />
      <mesh geometry={cylinder(0.04, 0.04, 0.32, 16)} position={[0.1, y - 0.52, edge + 0.32]} material={aluminium} />
      <mesh geometry={cylinder(0.15, 0.15, 0.07, 24)} position={[0.1, y - 0.68, edge + 0.32]} material={rubber} castShadow />
      <mesh geometry={torus(0.17, 0.03)} rotation={[Math.PI / 2, 0, 0]} position={[0.1, -0.5, z]} material={aluminium} />
    </group>
  )
}

/** Barre lumineuse ou ruban. Origine : le centre de l'écran. */
export function ScreenLight({ gear, plan, deskW, deskD }: { gear: Gear; plan: ScreenPlan; deskW: number; deskD: number }) {
  const light = useRef<THREE.RectAreaLight>(null)
  const wash = useRef<THREE.PointLight>(null)
  const night = useWorkspace((s) => s.night)
  useFrame((_, dt) => {
    if (light.current) light.current.intensity += ((night ? 9 : 2) - light.current.intensity) * ease(dt, 4)
    if (wash.current) {
      wash.current.intensity += ((night ? 150 : 3) - wash.current.intensity) * ease(dt, 4)
      wash.current.color.copy(diffuserMaterial.emissive)
    }
  })
  if (gear.shape.bar) {
    const bw = Math.min(plan.w * 0.62, 4.6)
    return (
      <group position={[0, plan.h / 2 + 0.16, 0.16]}>
        <mesh geometry={cylinder(0.095, 0.095, bw, 40)} rotation={[0, 0, Math.PI / 2]} material={shellDeep(false)} castShadow />
        <mesh geometry={roundedBox(bw - 0.16, 0.02, 0.08, 0.01)} position={[0, -0.09, 0.02]} material={lampMaterial} />
        <mesh geometry={roundedBox(0.34, 0.24, 0.34, 0.06)} position={[0, 0, -0.16]} material={shellDeep(false)} castShadow />
        <rectAreaLight ref={light} args={['#fff0d6', 2, bw, 0.12]} position={[0, -0.12, 0.05]} rotation={[-Math.PI / 2 + 0.25, 0, 0]} />
      </group>
    )
  }
  return (
    <group position={[-plan.x, -plan.y, -plan.z]}>
      <mesh geometry={roundedBox(deskW - 0.6, 0.05, 0.05, 0.02)} position={[0, -0.22, -deskD / 2 - 0.04]} material={diffuserMaterial} />
      <pointLight ref={wash} position={[0, 0.7, -deskD / 2 - 0.35]} distance={20} decay={1.7} intensity={2} />
    </group>
  )
}

const lampMaterial = new THREE.MeshStandardMaterial({ color: '#fff', emissive: '#ffe9c4', emissiveIntensity: 1.6, toneMapped: false })

/** Webcam, pincée sur le haut de l'écran. Origine : son pied. */
export function Webcam({ gear }: { gear: Gear }) {
  const white = gear.look === 'blanc'
  return (
    <group>
      <mesh geometry={roundedBox(0.26, 0.12, 0.34, 0.04)} position={[0, 0.02, -0.06]} material={shellSoft(white)} castShadow />
      <mesh geometry={roundedBox(0.92, 0.3, 0.24, 0.12)} position={[0, 0.24, 0]} material={shell(white)} castShadow />
      <mesh geometry={cylinder(0.115, 0.115, 0.04, 40)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.24, 0.125]} material={shellDeep(false)} />
      <mesh geometry={cylinder(0.07, 0.07, 0.02, 40)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.24, 0.15]} material={solid('lens', { color: '#0b1a24', roughness: 0.06, clearcoat: 1, env: 2 })} />
      <mesh geometry={cylinder(0.014, 0.014, 0.01, 16)} rotation={[Math.PI / 2, 0, 0]} position={[0.26, 0.24, 0.122]} material={lampMaterial} />
      <mesh geometry={roundedBox(0.04, 0.02, 0.02, 0.005)} position={[-0.26, 0.24, 0.122]} material={rubber} />
    </group>
  )
}
