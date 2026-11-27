import { useMemo } from 'react'
import * as THREE from 'three'
import type { Gear } from '../core/model'
import { aluminium, brushed, decal, diffuserMaterial, fabric, perforated, rubber, shell, shellDeep, shellSoft, solid, steel } from './materials'
import { cylinder, mouseShell, plane, roundedBox, slab, sphere, torus, tube } from './shapes'
import { meshTexture, textTexture, weaveTexture } from './textures'

/** Souris. Origine : le centre de sa base, pointée vers -z. */
export function MouseModel({ gear }: { gear: Gear }) {
  const white = gear.look === 'blanc'
  return (
    <group>
      <mesh geometry={mouseShell()} material={shell(white)} castShadow receiveShadow />
      {/* Séparation des boutons, molette, bouton latéral */}
      <mesh geometry={roundedBox(0.012, 0.02, 0.46, 0.005)} position={[0, 0.4, -0.31]} rotation={[-0.32, 0, 0]} material={shellDeep(white)} />
      <mesh geometry={cylinder(0.075, 0.075, 0.055, 32)} rotation={[0, 0, Math.PI / 2]} position={[0, 0.315, -0.37]} material={rubber} castShadow />
      <mesh geometry={torus(0.074, 0.008, 40)} rotation={[0, Math.PI / 2, 0]} position={[0, 0.315, -0.37]} material={gear.rgb ? diffuserMaterial : brushed} />
      {[-0.07, 0.13].map((z) => (
        <mesh key={z} geometry={roundedBox(0.03, 0.055, 0.17, 0.014)} position={[-0.29, 0.3, z]} rotation={[0, 0, 0.18]} material={shellDeep(white)} />
      ))}
      {gear.rgb && <mesh geometry={roundedBox(0.12, 0.012, 0.12, 0.005)} position={[0, 0.478, 0.2]} material={diffuserMaterial} />}
      {!gear.shape.wireless && <mesh geometry={tube([[0, 0.12, -0.6], [0.02, 0.06, -1.0], [-0.14, 0.03, -1.9], [0.1, 0.03, -3.1]], 0.024, 40)} material={rubber} castShadow />}
    </group>
  )
}

export function MousePad({ gear, wide }: { gear: Gear; wide: number }) {
  const large = gear.shape.large
  const w = large ? wide : 3.1
  const d = large ? 3.9 : 2.7
  const color = gear.look === 'blanc' ? '#b9bcb4' : gear.look === 'neutre' ? '#b9bfb6' : '#23272a'
  const cloth = useMemo(() => fabric(color, weaveTexture(), [large ? 34 : 14, large ? 18 : 12]), [color, large])
  return (
    <group>
      <mesh geometry={slab(w, d, 0.035, 0.16, 0.012)} material={cloth} receiveShadow castShadow />
      {gear.rgb && <mesh geometry={slab(w + 0.05, d + 0.05, 0.026, 0.18, 0.01)} material={diffuserMaterial} />}
    </group>
  )
}

/** Casque pendu à un crochet. Origine : le crochet, sous le plateau. */
export function HeadsetModel({ gear }: { gear: Gear }) {
  const white = gear.look === 'blanc'
  const cushion = solid(`cushion:${white}`, white ? { color: '#d9d6ce', roughness: 0.9 } : { color: '#1c1e20', roughness: 0.92 })
  const R = 0.82
  return (
    <group>
      <mesh geometry={roundedBox(0.34, 0.06, 0.8, 0.02)} position={[0, -0.02, 0]} material={steel(white)} castShadow />
      <mesh geometry={cylinder(0.12, 0.12, 0.46, 32)} rotation={[Math.PI / 2, 0, 0]} position={[0, -0.22, 0.1]} material={shell(white)} castShadow />
      <group position={[0, -1.2, 0.1]}>
        {/* Arceau et bandeau */}
        <mesh geometry={torus(R, 0.07, 64, Math.PI)} material={shell(white)} castShadow />
        <mesh geometry={torus(R - 0.1, 0.1, 64, Math.PI * 0.62)} rotation={[0, 0, Math.PI * 0.19]} material={cushion} castShadow />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * R, -0.06, 0]}>
            <mesh geometry={roundedBox(0.09, 0.5, 0.18, 0.04)} position={[s * 0.02, -0.08, 0]} material={brushed} castShadow />
            <group position={[s * 0.0, -0.46, 0]} rotation={[0, 0, Math.PI / 2]}>
              <mesh geometry={cylinder(0.43, 0.46, 0.22, 56)} position={[0, -s * 0.1, 0]} material={shell(white)} castShadow />
              <mesh geometry={torus(0.33, 0.13, 56)} rotation={[Math.PI / 2, 0, 0]} position={[0, s * 0.1, 0]} material={cushion} castShadow />
              <mesh geometry={cylinder(0.27, 0.27, 0.02, 48)} position={[0, -s * 0.22, 0]} material={gear.rgb ? diffuserMaterial : shellDeep(white)} />
            </group>
          </group>
        ))}
        <mesh geometry={tube([[-R - 0.06, -0.74, 0.12], [-R - 0.04, -0.98, 0.5], [-R + 0.2, -1.02, 0.86]], 0.03, 24)} material={shellDeep(white)} castShadow />
        <mesh geometry={sphere(0.075, 24)} position={[-R + 0.22, -1.02, 0.88]} material={rubber} castShadow />
      </group>
    </group>
  )
}

/** Micro : sur bras articulé ou sur pied. Origine : le pied. */
export function MicrophoneModel({ gear }: { gear: Gear }) {
  const white = gear.look === 'blanc'
  const grille = perforated(white, meshTexture(), [26, 14])
  const body = (
    <group>
      <mesh geometry={cylinder(0.3, 0.3, 0.6, 48)} position={[0, 0.5, 0]} material={shell(white)} castShadow />
      <mesh geometry={cylinder(0.295, 0.295, 0.5, 48)} position={[0, 1.05, 0]} material={solid(`mic-core:${white}`, { color: white ? '#bcbab3' : '#0d0e0f', roughness: 0.9 })} />
      <mesh geometry={cylinder(0.31, 0.31, 0.5, 64, true)} position={[0, 1.05, 0]} material={grille} castShadow />
      <mesh geometry={sphere(0.305, 40)} position={[0, 1.3, 0]} scale={[1, 0.45, 1]} material={shell(white)} castShadow />
      <mesh geometry={torus(0.305, 0.018)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.79, 0]} material={gear.rgb ? diffuserMaterial : brushed} />
      <mesh geometry={cylinder(0.08, 0.08, 0.05, 32)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.5, 0.3]} material={brushed} />
    </group>
  )
  // Bras pincé au bord gauche du bureau (origine : le bord du plateau), micro suspendu au-dessus du clavier.
  if (gear.shape.arm) {
    const arm = shell(white)
    const metal = steel(white)
    const elbow: [number, number, number] = [0.7, 3.05, 0.45]
    const tip: [number, number, number] = [1.65, 3.1, 1.75]
    return (
      <group>
        <mesh geometry={roundedBox(0.55, 0.08, 0.5, 0.03)} position={[0.22, 0.04, 0]} material={metal} castShadow />
        <mesh geometry={roundedBox(0.08, 0.52, 0.5, 0.03)} position={[-0.04, -0.15, 0]} material={metal} castShadow />
        <mesh geometry={roundedBox(0.55, 0.08, 0.5, 0.03)} position={[0.22, -0.37, 0]} material={metal} castShadow />
        <mesh geometry={cylinder(0.035, 0.035, 0.3, 16)} position={[0.3, -0.52, 0]} material={aluminium} />
        <mesh geometry={cylinder(0.12, 0.12, 0.06, 24)} position={[0.3, -0.67, 0]} material={rubber} castShadow />
        <mesh geometry={cylinder(0.1, 0.1, 0.18, 24)} position={[0.22, 0.17, 0]} material={metal} castShadow />
        <mesh geometry={cylinder(0.055, 0.055, 0.8, 16)} position={[0.22, 0.65, 0]} material={metal} castShadow />
        {/* Deux tiges par segment, comme les vrais bras à ressort. */}
        <mesh geometry={tube([[0.22, 1.02, -0.05], [0.45, 2.0, 0.2], elbow], 0.05, 24)} material={arm} castShadow />
        <mesh geometry={tube([[0.32, 1.0, 0.05], [0.57, 1.95, 0.3], [0.8, 2.95, 0.53]], 0.025, 16)} material={metal} />
        <mesh geometry={cylinder(0.13, 0.13, 0.2, 24)} rotation={[Math.PI / 2, 0, 0.5]} position={elbow} material={metal} castShadow />
        <mesh geometry={tube([elbow, [1.25, 3.3, 1.1], tip], 0.045, 24)} material={arm} castShadow />
        <mesh geometry={tube([[0.8, 2.92, 0.51], [1.25, 3.12, 1.15], [1.6, 3.0, 1.72]], 0.022, 16)} material={metal} />
        <mesh geometry={sphere(0.09, 16)} position={tip} material={brushed} castShadow />
        <mesh geometry={cylinder(0.035, 0.035, 0.2, 12)} position={[tip[0], tip[1] - 0.1, tip[2]]} material={brushed} />
        <group position={[tip[0], tip[1] - 0.12, tip[2]]} rotation={[-0.35, 0, Math.PI]} scale={0.95}>
          {body}
        </group>
      </group>
    )
  }
  return (
    <group>
      <mesh geometry={cylinder(0.56, 0.6, 0.08, 56)} position={[0, 0.04, 0]} material={steel(white)} castShadow receiveShadow />
      <mesh geometry={cylinder(0.05, 0.05, 0.5, 24)} position={[0, 0.3, 0]} material={brushed} castShadow />
      <group position={[0, 0.34, 0]} rotation={[0.12, 0, 0]}>
        {body}
      </group>
    </group>
  )
}

/** Une enceinte. Origine : sa base. */
export function Speaker({ gear }: { gear: Gear }) {
  const white = gear.look === 'blanc'
  const bar = /z407|m60|z150|z207|g2000/.test(gear.id)
  const h = bar ? 1.75 : 2.15
  const w = bar ? 0.95 : 1.3
  return (
    <group>
      <mesh geometry={roundedBox(w, h, 1.15, 0.12, 4)} position={[0, h / 2, 0]} material={shell(white)} castShadow receiveShadow />
      <mesh geometry={roundedBox(w - 0.08, h - 0.1, 0.04, 0.08)} position={[0, h / 2, 0.575]} material={shellSoft(white)} />
      {[{ y: h * 0.34, r: w * 0.36 }, { y: h * 0.74, r: w * 0.2 }].map(({ y, r }) => (
        <group key={y} position={[0, y, 0.6]} rotation={[Math.PI / 2, 0, 0]}>
          <mesh geometry={torus(r, 0.035)} rotation={[Math.PI / 2, 0, 0]} material={brushed} />
          <mesh geometry={cylinder(r, r * 0.4, 0.1, 48)} position={[0, -0.02, 0]} material={shellDeep(false)} />
          <mesh geometry={sphere(r * 0.36, 32)} scale={[1, 0.5, 1]} position={[0, 0.02, 0]} material={rubber} />
        </group>
      ))}
      {gear.rgb && <mesh geometry={roundedBox(w + 0.03, 0.04, 1.18, 0.02)} position={[0, 0.06, 0]} material={diffuserMaterial} />}
    </group>
  )
}

/** Petite plante : seule décoration, pour donner l'échelle. */
export function Plant() {
  const leaves = useMemo(() => {
    const shape = new THREE.Shape()
    shape.moveTo(0, 0)
    shape.quadraticCurveTo(0.2, 0.34, 0, 0.86)
    shape.quadraticCurveTo(-0.2, 0.34, 0, 0)
    const g = new THREE.ShapeGeometry(shape, 10)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      pos.setZ(i, -(y * y) * 0.42 + Math.abs(pos.getX(i)) * 0.5)
    }
    g.computeVertexNormals()
    return g
  }, [])
  const green = useMemo(() => new THREE.MeshStandardMaterial({ color: '#4c8a62', roughness: 0.62, side: THREE.DoubleSide }), [])
  return (
    <group>
      <mesh geometry={cylinder(0.42, 0.33, 0.62, 48)} position={[0, 0.31, 0]} material={solid('pot', { color: '#e8dfd0', roughness: 0.85 })} castShadow receiveShadow />
      <mesh geometry={cylinder(0.37, 0.37, 0.02, 40)} position={[0, 0.6, 0]} material={solid('soil', { color: '#54433a', roughness: 1 })} />
      {Array.from({ length: 17 }, (_, i) => {
        const a = i * 2.399
        const tilt = 0.18 + (i / 17) * 0.75
        return <mesh key={i} geometry={leaves} material={green} position={[Math.cos(a) * 0.1, 0.6, Math.sin(a) * 0.1]} rotation={[0, -a + Math.PI / 2, 0]} scale={1.12 - (i / 17) * 0.35} castShadow onUpdate={(m) => m.rotateX(-tilt)} />
      })}
    </group>
  )
}

/** Dessous de verre et tasse : une trace de vie. */
export function Mug() {
  return (
    <group>
      <mesh geometry={cylinder(0.46, 0.46, 0.04, 48)} position={[0, 0.02, 0]} material={solid('cork', { color: '#c9a574', roughness: 0.95 })} receiveShadow castShadow />
      <mesh geometry={cylinder(0.32, 0.29, 0.72, 48, true)} position={[0, 0.4, 0]} material={cup} castShadow receiveShadow />
      <mesh geometry={cylinder(0.3, 0.3, 0.01, 40)} position={[0, 0.66, 0]} material={solid('coffee', { color: '#3d2619', roughness: 0.25 })} />
      <mesh geometry={torus(0.19, 0.045, 32)} position={[0.38, 0.42, 0]} material={cup} castShadow />
      <mesh geometry={plane(0.2, 0.06)} position={[0, 0.4, 0.31]} material={decal(textTexture('établi', '#2f7d5c', 256, 80, 60, 'center'), 'mug')} />
    </group>
  )
}

const cup = new THREE.MeshPhysicalMaterial({ color: '#f4f1ea', roughness: 0.35, clearcoat: 0.5, side: THREE.DoubleSide })
void aluminium
