import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Gear } from '../core/model'
import { keyboardLook } from './gearlook'
import { brushed, decal, diffuserMaterial, rubber, shell, shellDeep, shellSoft, solid, steel } from './materials'
import { cylinder, keycap, plane, roundedBox, slab } from './shapes'
import { textTexture } from './textures'

type Layout = '60' | '75' | 'tkl' | 'full'

const U = 0.19

/** Rangées en unités de touche. Les nombres négatifs sont des espaces. */
function rows(layout: Layout): number[][] {
  const num = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2]
  const tab = [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5]
  const caps = [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25]
  const shiftRow = [1.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75]
  const space = [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25]
  const fn = [1, -1, 1, 1, 1, 1, -0.5, 1, 1, 1, 1, -0.5, 1, 1, 1, 1]
  if (layout === '60') return [num, tab, caps, shiftRow, space]
  if (layout === '75')
    return [
      [1, -0.25, 1, 1, 1, 1, -0.25, 1, 1, 1, 1, -0.25, 1, 1, 1, 1, -0.25, 1],
      [...num, 1],
      [...tab, 1],
      [...caps, 1],
      [1.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75, 1, 1],
      [1.25, 1.25, 1.25, 6.25, 1, 1, 1, -0.0, 1, 1, 1],
    ]
  const nav = [-0.25, 1, 1, 1]
  const tkl = [
    [...fn, ...nav],
    [...num, ...nav],
    [...tab, ...nav],
    [...caps, -0.25, -1, -1, -1],
    [...shiftRow, -0.25, -1, 1, -1],
    [...space, ...nav],
  ]
  if (layout === 'tkl') return tkl
  const pad = [[-0.25, -1, -1, -1, -1], [-0.25, 1, 1, 1, 1], [-0.25, 1, 1, 1, 1], [-0.25, 1, 1, 1, -1], [-0.25, 1, 1, 1, 1], [-0.25, 2, 1, -1]]
  return tkl.map((row, i) => [...row, ...pad[i]!])
}

const width = (row: number[]) => row.reduce((n, k) => n + Math.abs(k), 0)

/** Clavier. Origine au centre, posé à y = 0. La gamme se voit : matière, hauteur des touches, éclairage, réglages. */
export function KeyboardModel({ gear }: { gear: Gear }) {
  const white = gear.look === 'blanc'
  const look = keyboardLook(gear)
  const layout = gear.shape.layout ?? 'tkl'
  const { groups, W, D } = useMemo(() => {
    const list = rows(layout)
    const total = Math.max(...list.map(width))
    const map = new Map<number, Key[]>()
    const gapRow = list.length === 6 ? 0.04 : 0
    list.forEach((row, r) => {
      let x = -total / 2
      row.forEach((key, i) => {
        const w = Math.abs(key)
        if (key > 0) {
          const edge = key !== 1 || i === 0
          const accent = (r === 0 && i === 0) || (key === 2.25 && r > 1)
          const tone = accent ? 2 : edge && key < 6 ? 1 : 0
          if (!map.has(w)) map.set(w, [])
          map.get(w)!.push({ x: (x + w / 2) * U, z: (r - (list.length - 1) / 2) * U + (r > 0 ? gapRow / 2 : -gapRow), tone })
        }
        x += w
      })
    })
    const rim = look.chunky ? 0.38 : look.metal ? 0.12 : 0.22
    return { groups: [...map], W: total * U + rim, D: list.length * U + rim + 0.02 }
  }, [layout, look.chunky, look.metal])
  // Un clavier fin : boîtier et touches deux fois moins hauts.
  const body = look.flat ? 0.1 : 0.17
  const top = body + 0.015
  const perKey = look.light === 'touches' || look.light === 'arcenciel'
  const inset = look.chunky ? 0.26 : 0.1

  return (
    <group rotation={[look.flat ? 0.035 : 0.07, 0, 0]} position={[0, 0.06, 0]}>
      <mesh geometry={slab(W, D, body, look.chunky ? 0.2 : 0.09, 0.025)} position={[0, 0.02, 0]} material={look.metal ? steel(white) : shell(white)} castShadow receiveShadow />
      <mesh geometry={slab(W - inset, D - inset, 0.02, 0.05, 0.006)} position={[0, top, 0]} material={look.metal ? brushed : shellSoft(white)} receiveShadow />
      {look.light !== 'aucune' && <mesh geometry={slab(W + 0.015, D + 0.015, 0.022, 0.09, 0.005)} position={[0, 0.03, 0]} material={diffuserMaterial} />}
      {groups.map(([w, keys]) => (
        <group key={`${layout}:${w}`}>
          <Keys w={w} keys={keys} white={white} accent={look.accent} y={top + (look.flat ? 0.05 : 0.08)} h={look.flat ? 0.05 : 0.12} gap={perKey ? 0.034 : 0.016} />
          {perKey && <KeyGlow w={w} keys={keys} half={W / 2} y={top + 0.024} rainbow={look.light === 'arcenciel'} />}
        </group>
      ))}
      {look.control === 'bouton' && <mesh geometry={cylinder(0.085, 0.085, 0.13, 40)} position={[W / 2 - 0.2, top + 0.09, -D / 2 + 0.17]} material={brushed} castShadow />}
      {look.control === 'rouleau' && <mesh geometry={cylinder(0.05, 0.05, 0.34, 28)} rotation={[0, 0, Math.PI / 2]} position={[W / 2 - 0.34, top + 0.04, -D / 2 + 0.07]} material={brushed} castShadow />}
      {look.control === 'barre' && <mesh geometry={roundedBox(0.05, 0.035, D * 0.45, 0.015)} position={[-W / 2 - 0.016, body, 0]} material={brushed} />}
      {look.rest && <mesh geometry={slab(W, 0.52, 0.08, 0.14, 0.025)} position={[0, -0.02, D / 2 + 0.27]} material={shellDeep(white)} castShadow receiveShadow />}
      {/* La marque, sur la tranche avant. */}
      <mesh geometry={plane(0.62, 0.075)} position={[0, 0.02 + body / 2, D / 2 + 0.004]} material={decal(textTexture(gear.brand.toUpperCase(), white ? '#55595c' : '#cfd3d5', 640, 80, 54, 'center'), `kbd:${gear.brand}:${white}`)} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={roundedBox(0.3, 0.08, 0.1, 0.02)} position={[s * (W / 2 - 0.4), -0.015, -D / 2 + 0.15]} material={rubber} />
      ))}
      {!gear.shape.wireless && <Cable />}
    </group>
  )
}

const WHITE_TONES = ['#eceae4', '#c9cbc8']
const BLACK_TONES = ['#2b2e31', '#1f2224']

type Key = { x: number; z: number; tone: 0 | 1 | 2 }

function Keys({ w, keys, white, accent, y, h, gap }: { w: number; keys: Key[]; white: boolean; accent: string; y: number; h: number; gap: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    const tones = [...(white ? WHITE_TONES : BLACK_TONES), accent]
    keys.forEach((key, i) => {
      ref.current!.setMatrixAt(i, m.makeTranslation(key.x, y, key.z))
      ref.current!.setColorAt(i, c.set(tones[key.tone]!))
    })
    ref.current!.instanceMatrix.needsUpdate = true
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true
  }, [keys, white, accent, y, h, gap])
  return <instancedMesh key={`${h}:${gap}`} ref={ref} args={[keycap(w * U - gap, U - gap, h), solid('keycap', { color: '#ffffff', roughness: 0.62 }), keys.length]} castShadow receiveShadow />
}

/** Teinte propre à chaque touche pour le dégradé ; elle ne dépend pas de la lumière de la pièce. */
const rainbowMaterial = new THREE.MeshBasicMaterial({ toneMapped: false })

/** La lumière qui sort entre les touches. */
function KeyGlow({ w, keys, half, y, rainbow }: { w: number; keys: Key[]; half: number; y: number; rainbow: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    keys.forEach((key, i) => {
      ref.current!.setMatrixAt(i, m.makeTranslation(key.x, y, key.z))
      if (rainbow) ref.current!.setColorAt(i, c.setHSL((((key.x + half) / (half * 2)) * 0.85) % 1, 0.9, 0.55))
    })
    ref.current!.instanceMatrix.needsUpdate = true
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true
  }, [keys, half, y, rainbow])
  return <instancedMesh key={`${rainbow}`} ref={ref} args={[roundedBox(w * U - 0.004, 0.012, U - 0.004, 0.005), rainbow ? rainbowMaterial : diffuserMaterial, keys.length]} />
}

function Cable() {
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([[-0.4, 0.06, -0.6], [-0.5, 0.0, -1.1], [-0.2, -0.03, -1.9], [-0.5, -0.03, -3.0]].map((p) => new THREE.Vector3(...(p as [number, number, number]))))
    return new THREE.TubeGeometry(curve, 40, 0.028, 10)
  }, [])
  return <mesh geometry={geometry} material={rubber} castShadow />
}
