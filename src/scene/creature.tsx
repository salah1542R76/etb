import { useCursor } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { play } from '../state/sound'
import { ease } from './hotspot'
import { Tag } from './labels'
import { t } from '../i18n'
import { glowMaterial, solid } from './materials'
import { Kit } from './merge'
import { ROOM, robotAt } from './roomplan'
import { cylinder, lathe, plane, sphere, torus, tube } from './shapes'
import { softDot } from './textures'

/** Libère la mémoire graphique des formes fusionnées. */
const disposeKit = (...groups: THREE.Object3D[]) => {
  for (const g of groups) g.traverse((o) => (o as THREE.Mesh).geometry?.dispose())
}

const FUR = '#d8965c'
const STRIPE = '#b9743c'
const CREAM = '#f3e3cf'
const dark = solid('cat-dark', { color: '#2b211c', roughness: 0.4 })
const iris = solid('cat-eye', { color: '#8fcf7a', roughness: 0.15, clearcoat: 1 })
const love = new THREE.MeshBasicMaterial({ color: '#ff5c7a', transparent: true, opacity: 0, depthWrite: false })

const HEART = (() => {
  const s = new THREE.Shape()
  s.moveTo(0, -0.3)
  s.bezierCurveTo(-0.5, 0.05, -0.34, 0.42, 0, 0.18)
  s.bezierCurveTo(0.34, 0.42, 0.5, 0.05, 0, -0.3)
  return new THREE.ShapeGeometry(s, 10)
})()

/** Chat roulé en boule. Il respire, remue l'oreille et la queue. On peut le caresser. */
export function Cat({ calm }: { calm: boolean }) {
  const body = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const ear = useRef<THREE.Group>(null)
  const tail = useRef<THREE.Group>(null)
  const hearts = useRef<THREE.Group>(null)
  const since = useRef(-10)
  const petted = useRef(false)
  const [awake, setAwake] = useState(false)
  const [hover, setHover] = useState(false)
  useCursor(hover)

  const parts = useMemo(() => {
    const curl = new Kit()
    const n = 15
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1)
      const a = -0.62 + u * 4.3
      const r = 0.6 + 0.36 * Math.sin(Math.PI * Math.min(1, u * 1.05))
      curl.add(sphere(1, 28), i % 4 === 2 ? STRIPE : FUR, [Math.cos(a) * 1.05, r * 0.82, Math.sin(a) * 1.05], [0, 0, 0], [r, r * 0.86, r])
    }
    const face = new Kit()
    face.add(sphere(0.7, 32), FUR, [0, 0, 0], [0, 0, 0], [1, 0.88, 0.96])
    face.add(sphere(0.24, 20), CREAM, [-0.15, -0.2, 0.55], [0, 0, 0], [1, 0.8, 0.8])
    face.add(sphere(0.24, 20), CREAM, [0.15, -0.2, 0.55], [0, 0, 0], [1, 0.8, 0.8])
    face.add(sphere(0.07, 14), '!#d98a86', [0, -0.07, 0.74], [0, 0, 0], [1.2, 0.8, 0.7])
    for (const s of [-0.16, 0, 0.16]) face.add(sphere(0.09, 12), STRIPE, [s, 0.5, 0.28], [0, 0, 0], [0.5, 1.1, 1])
    const side = (s: number) => {
      const e = new Kit()
      e.add(cylinder(0.01, 0.27, 0.46, 20), FUR, [0, 0.18, 0], [0, 0, 0], [1, 1, 0.5])
      e.add(cylinder(0.01, 0.17, 0.32, 20), '#eab79c', [0, 0.14, 0.06], [0, 0, 0], [1, 1, 0.4])
      const g = e.build()
      g.position.set(s * 0.4, 0.42, -0.02)
      g.rotation.z = -s * 0.36
      return g
    }
    const brush = new Kit()
    const loop = Array.from({ length: 9 }, (_, i): [number, number, number] => {
      const a = 3.5 + (i / 8) * 2.25
      const r = 1.5 + Math.sin((i / 8) * Math.PI) * 0.34
      return [Math.cos(a) * r, 0.3 - i * 0.008, Math.sin(a) * r]
    })
    brush.add(tube(loop, 0.22, 48), FUR)
    const end = loop[8]!
    brush.add(sphere(0.25, 18), STRIPE, end)
    const paws = new Kit()
    paws.add(sphere(0.3, 18), CREAM, [1.35, 0.2, -0.55], [0, 0, 0], [1.3, 0.75, 0.9])
    paws.add(sphere(0.28, 18), CREAM, [1.2, 0.2, -0.05], [0, 0, 0], [1.2, 0.75, 0.9])
    return { curl: curl.build(), face: face.build(), left: side(-1), right: side(1), brush: brush.build(), paws: paws.build() }
  }, [])

  useEffect(() => () => disposeKit(parts.curl, parts.face, parts.left, parts.right, parts.brush, parts.paws), [parts])

  useFrame(({ clock }, dt) => {
    const t = clock.elapsedTime
    if (petted.current) {
      since.current = t
      petted.current = false
    }
    const gone = t - since.current
    const up = gone < 4.5 ? 1 : 0
    if (awake && !up) setAwake(false)
    if (!calm) {
      if (body.current) body.current.scale.y = 1 + Math.sin(t * 1.7) * 0.022
      if (tail.current) tail.current.rotation.y = Math.max(0, Math.sin(t * 0.42) - 0.72) * Math.sin(t * 7) * 0.5 + (up ? Math.sin(t * 4) * 0.12 : 0)
      if (ear.current) ear.current.rotation.x = Math.max(0, Math.sin(t * 0.61 + 2) - 0.94) * Math.sin(t * 40) * 4
    }
    if (head.current) {
      const k = ease(dt, 5)
      head.current.position.y += (0.6 + up * 0.5 - head.current.position.y) * k
      head.current.rotation.z += ((up ? 0.12 : 0.34) - head.current.rotation.z) * k
    }
    if (hearts.current) {
      hearts.current.visible = gone < 2.4
      hearts.current.children.forEach((h, i) => {
        const u = THREE.MathUtils.clamp((gone - i * 0.28) / 1.7, 0, 1)
        h.position.set(0.9 + Math.sin(u * 5 + i * 2) * 0.24 + (i - 1) * 0.34, 1.7 + u * 2.6, -0.8)
        h.scale.setScalar(u === 0 ? 0.0001 : Math.sin(Math.min(1, u * 3) * 1.57) * (0.9 - i * 0.14))
      })
      love.opacity = THREE.MathUtils.clamp(2.2 - gone, 0, 1)
    }
  })

  return (
    <group
      onPointerOver={(e: ThreeEvent<PointerEvent>) => (e.stopPropagation(), setHover(true))}
      onPointerOut={() => setHover(false)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 6) return
        e.stopPropagation()
        petted.current = true
        setAwake(true)
        play('purr')
      }}
    >
      <group ref={body}>
        <primitive object={parts.curl} />
        <primitive object={parts.paws} />
      </group>
      <group ref={tail}>
        <primitive object={parts.brush} />
      </group>
      <group ref={head} position={[0.86, 0.6, -1.02]} rotation={[0, 1.15, 0.34]}>
        <primitive object={parts.face} />
        <primitive object={parts.left} />
        <group ref={ear}>
          <primitive object={parts.right} />
        </group>
        {[-1, 1].map((s) =>
          awake ? (
            <group key={s} position={[s * 0.27, 0.1, 0.56]}>
              <mesh geometry={sphere(0.12, 18)} material={iris} />
              <mesh geometry={sphere(0.07, 14)} position={[0, 0, 0.07]} scale={[0.6, 1.2, 1]} material={dark} />
            </group>
          ) : (
            <mesh key={s} geometry={torus(0.11, 0.022, 20, Math.PI)} position={[s * 0.27, 0.12, 0.61]} rotation={[0, s * 0.3, Math.PI]} material={dark} />
          ),
        )}
      </group>
      <group ref={hearts} visible={false} rotation={[0, 0, 0]}>
        {[0, 1, 2].map((i) => (
          <mesh key={i} geometry={HEART} material={love} rotation={[0, Math.PI / 2.4, 0]} />
        ))}
      </group>
      {hover && <Tag at={[0.2, 2.4, 0]}>Pixel</Tag>}
    </group>
  )
}

const ground = new THREE.MeshBasicMaterial({ map: softDot('20,16,12'), transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })

/** Robot aspirateur : fait sa ronde entre les meubles. Un clic, et il tourne sur lui-même. */
export function Vacuum({ calm }: { calm: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const top = useRef<THREE.Group>(null)
  const time = useRef(0)
  const spin = useRef(0)
  const [hover, setHover] = useState(false)
  useCursor(hover)
  const shape = useMemo(() => {
    const k = new Kit()
    k.add(lathe([[0, 0.1], [1.4, 0.1], [1.52, 0.2], [1.55, 0.36], [1.55, 0.66], [1.46, 0.82], [1.2, 0.87], [0, 0.88]], 56), '!#eceae4', [0, 0, 0], [0, 0, 0], 1, false)
    k.add(cylinder(1.565, 1.565, 0.2, 56, true), '!#2b2e31', [0, 0.36, 0], [0, 0, 0], 1, false)
    k.add(cylinder(0.5, 0.54, 0.2, 36), '!#2b2e31', [0, 0.97, -0.2], [0, 0, 0], 1, false)
    k.add(cylinder(0.36, 0.36, 0.02, 30), '!#d9d6cd', [0, 0.89, 0.75], [0, 0, 0], 1, false)
    return k.build()
  }, [])

  useEffect(() => () => disposeKit(shape), [shape])

  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1)
    if (!calm && spin.current <= 0) time.current += step
    spin.current = Math.max(0, spin.current - step)
    const { x, z, heading } = robotAt(time.current)
    if (ref.current) {
      ref.current.position.set(x, ROOM.y0 + (onRug(x, z) ? 0.14 : 0), z)
      ref.current.rotation.y = heading + spin.current * Math.PI * 2
    }
    if (top.current && !calm) top.current.rotation.y += step * 5
  })

  return (
    <group
      ref={ref}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => (e.stopPropagation(), setHover(true))}
      onPointerOut={() => setHover(false)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 6) return
        e.stopPropagation()
        spin.current = 1
        play('open')
      }}
    >
      <primitive object={shape} />
      <mesh geometry={torus(0.66, 0.035, 48)} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.9, -0.2]} material={glowMaterial} />
      <group ref={top} position={[0, 1.08, -0.2]}>
        <mesh geometry={cylinder(0.05, 0.05, 0.03, 12)} position={[0.26, 0, 0]} material={glowMaterial} />
      </group>
      <mesh geometry={plane(4, 4)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} material={ground} />
      {hover && <Tag at={[0, 2, 0]}>{t('scene.robot')}</Tag>}
    </group>
  )
}

const onRug = (x: number, z: number) => x > -7 && x < 13 && z > 12.5 && z < 27.5
