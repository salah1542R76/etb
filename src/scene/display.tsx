import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Gear } from '../core/model'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { ease } from './hotspot'
import type { ScreenPlan } from './layout'
import { screenLook, type ScreenLook } from './gearlook'
import { aluminium, brushed, decal, diffuserMaterial, rubber, shell, shellDeep, shellSoft, solid, steel } from './materials'
import { textTexture } from './textures'
import { bentPanel, cylinder, plane, roundedBox, slab, torus, tube } from './shapes'
import { getSim } from './simhost'
import { Tag } from './labels'
import { TIKWAVE_URL, tikwaveAd } from './tikwave'
import { t } from '../i18n'
import { useLang } from '../i18n/react'

/** Dalle d'écran, avec son pied ou sans quand un bras la porte. */
export function Monitor({ gear, plan, stand }: { gear: Gear; plan: ScreenPlan; stand: boolean }) {
  const { w, h, curved } = plan
  const white = gear.look === 'blanc'
  const look = screenLook(gear)
  const RADIUS = look.radius
  // La dalle : le boîtier moins les bords, avec un bandeau en bas.
  const gw = w - look.bezel * 2
  const gh = h - look.bezel - look.chin
  const lift = (look.chin - look.bezel) / 2
  const depth = look.slim ? 0.07 : 0.14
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
    if (!curved) return plane(gw, gh)
    const g = new THREE.PlaneGeometry(gw, gh, 64, 1)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i) / RADIUS
      pos.setXYZ(i, Math.sin(a) * RADIUS, pos.getY(i), RADIUS - Math.cos(a) * RADIUS)
    }
    g.computeVertexNormals()
    return g
  }, [gw, gh, curved, RADIUS])

  // Seul l'écran courbe fabrique sa vitre sur mesure : on la libère quand elle change.
  useEffect(() => () => (curved ? glassGeometry.dispose() : undefined), [glassGeometry, curved])
  useEffect(() => () => material.dispose(), [material])

  return (
    <group>
      <mesh geometry={curved ? bentPanel(w, h, depth, RADIUS) : roundedBox(w, h, depth, look.slim ? 0.02 : 0.06)} material={look.slim ? steel(white) : shell(white)} castShadow receiveShadow />
      <mesh geometry={glassGeometry} position={[0, lift, depth / 2 + (curved ? 0.01 : 0.003)]} material={material} />
      {/* La marque sur le bandeau du bas */}
      <mesh geometry={plane(0.7, Math.min(0.085, look.chin * 0.8))} position={[0, -h / 2 + look.chin / 2, depth / 2 + 0.008]} material={decal(textTexture(gear.brand.toUpperCase(), white ? '#4d5154' : '#b9bec1', 640, 80, 54, 'center'), `screen:${gear.brand}:${white}`)} />
      {/* Bloc arrière */}
      <mesh geometry={roundedBox(Math.min(w * (look.slim ? 0.34 : 0.46), 3), h * (look.slim ? 0.38 : 0.5), 0.28, 0.1)} position={[0, 0, -0.14 - depth / 7 + (curved ? 0.02 : 0)]} material={shellSoft(white)} castShadow />
      {look.rearLight && <mesh geometry={torus(Math.min(0.62, h * 0.2), 0.035, 48)} position={[0, 0, -0.32]} material={diffuserMaterial} />}
      {/* Œillères d'esport : elles coupent les reflets et le regard des voisins. */}
      {look.foot === 'pro' && [-1, 1].map((s) => <mesh key={s} geometry={roundedBox(0.07, h * 0.86, 0.75, 0.025)} position={[s * (w / 2 + 0.03), 0.06, 0.3]} material={shellDeep(false)} castShadow />)}
      {/* Écran regardé de près, sans partie : le lien de l'encart, à toucher exprès plutôt que tout l'écran. */}
      {onScreen && !chosen && (
        <Tag at={[0, -h / 2 - 0.3, 0.2]} href={TIKWAVE_URL} strong>
          {t('tikwave.getOn')}
        </Tag>
      )}
      {stand && (
        <group position={[0, -plan.y, 0]}>
          <Foot look={look} white={white} y={plan.y} w={w} />
        </group>
      )}
    </group>
  )
}

/** Pied d'écran. Origine : sur le bureau, sous le centre de l'écran. */
function Foot({ look, white, y, w }: { look: ScreenLook; white: boolean; y: number; w: number }) {
  const body = look.foot === 'lame' || look.foot === 'trepied' ? steel(white) : shell(white)
  const accent = solid(`screenaccent:${look.accent}`, { color: look.accent, roughness: 0.4 })
  const span = Math.min(2.9, w * 0.42)
  return (
    <group>
      <mesh geometry={roundedBox(look.foot === 'lame' ? 0.5 : look.foot === 'plat' ? 0.26 : 0.38, y + 0.1, look.foot === 'lame' ? 0.08 : 0.16, 0.04)} position={[0, y / 2 + 0.05, -0.42]} material={body} castShadow />
      {look.foot === 'plat' && <mesh geometry={cylinder(0.78, 0.84, 0.07, 48)} position={[0, 0.035, -0.2]} material={body} castShadow receiveShadow />}
      {look.foot === 'carre' && <mesh geometry={slab(1.7, 1.25, 0.07, 0.06, 0.015)} position={[0, 0, -0.2]} material={brushed} castShadow receiveShadow />}
      {look.foot === 'lame' && <mesh geometry={slab(span, 0.95, 0.045, 0.04, 0.012)} position={[0, 0, -0.22]} material={body} castShadow receiveShadow />}
      {look.foot === 'pro' && <mesh geometry={slab(1.55, 1.5, 0.1, 0.3, 0.025)} position={[0, 0, -0.15]} material={body} castShadow receiveShadow />}
      {(look.foot === 'v' || look.foot === 'trepied') &&
        [-1, 1].map((s) => (
          <group key={s} position={[0, 0.045, -0.42]} rotation={[0, s * 0.9, 0]}>
            <mesh geometry={roundedBox(0.2, 0.08, span * 0.55, 0.035)} position={[0, 0, span * 0.27]} material={body} castShadow receiveShadow />
            <mesh geometry={roundedBox(0.205, 0.025, 0.22, 0.01)} position={[0, 0.034, span * 0.46]} material={accent} />
          </group>
        ))}
      {look.foot === 'trepied' && <mesh geometry={roundedBox(0.2, 0.08, 0.85, 0.035)} position={[0, 0.045, -0.78]} material={body} castShadow />}
      {look.foot === 'pro' && <mesh geometry={torus(0.17, 0.035, 40)} position={[0, y * 0.55, -0.42]} material={accent} />}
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
