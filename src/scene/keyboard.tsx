import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Gear } from '../core/model'
import { brushed, diffuserMaterial, rubber, shell, shellSoft, solid } from './materials'
import { cylinder, keycap, roundedBox, slab } from './shapes'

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

/** Clavier. Origine au centre, posé à y = 0. */
export function KeyboardModel({ gear }: { gear: Gear }) {
  const white = gear.look === 'blanc'
  const layout = gear.shape.layout ?? 'tkl'
  const { groups, W, D } = useMemo(() => {
    const list = rows(layout)
    const total = Math.max(...list.map(width))
    const map = new Map<number, { x: number; z: number; tone: 0 | 1 | 2 }[]>()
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
    return { groups: [...map], W: total * U + 0.22, D: list.length * U + 0.24 }
  }, [layout])

  return (
    <group rotation={[0.07, 0, 0]} position={[0, 0.06, 0]}>
      <mesh geometry={slab(W, D, 0.17, 0.09, 0.025)} position={[0, 0.02, 0]} material={shell(white)} castShadow receiveShadow />
      <mesh geometry={slab(W - 0.12, D - 0.12, 0.02, 0.05, 0.006)} position={[0, 0.185, 0]} material={shellSoft(white)} receiveShadow />
      {gear.rgb && <mesh geometry={slab(W + 0.015, D + 0.015, 0.022, 0.09, 0.005)} position={[0, 0.03, 0]} material={diffuserMaterial} />}
      {groups.map(([w, keys]) => (
        <Keys key={`${layout}:${w}`} w={w} keys={keys} white={white} />
      ))}
      {layout === '75' && <mesh geometry={cylinder(0.085, 0.085, 0.13, 40)} position={[W / 2 - 0.24, 0.26, -D / 2 + 0.2]} material={brushed} castShadow />}
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={roundedBox(0.3, 0.08, 0.1, 0.02)} position={[s * (W / 2 - 0.4), -0.015, -D / 2 + 0.15]} material={rubber} />
      ))}
      {!gear.shape.wireless && <Cable />}
    </group>
  )
}

const WHITE_TONES = ['#eceae4', '#c3cfc6', '#2f7d5c']
const BLACK_TONES = ['#2b2e31', '#1f2224', '#3f9a72']

function Keys({ w, keys, white }: { w: number; keys: { x: number; z: number; tone: 0 | 1 | 2 }[]; white: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    const tones = white ? WHITE_TONES : BLACK_TONES
    keys.forEach((key, i) => {
      ref.current!.setMatrixAt(i, m.makeTranslation(key.x, 0.265, key.z))
      ref.current!.setColorAt(i, c.set(tones[key.tone]!))
    })
    ref.current!.instanceMatrix.needsUpdate = true
    if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true
  }, [keys, white])
  return <instancedMesh ref={ref} args={[keycap(w * U - 0.016, U - 0.016, 0.12), solid('keycap', { color: '#ffffff', roughness: 0.62 }), keys.length]} castShadow receiveShadow />
}

function Cable() {
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([[-0.4, 0.06, -0.6], [-0.5, 0.0, -1.1], [-0.2, -0.03, -1.9], [-0.5, -0.03, -3.0]].map((p) => new THREE.Vector3(...(p as [number, number, number]))))
    return new THREE.TubeGeometry(curve, 40, 0.028, 10)
  }, [])
  return <mesh geometry={geometry} material={rubber} castShadow />
}
