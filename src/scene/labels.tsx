import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import type { V3 } from './layout'

interface Entry {
  id: number
  text: string
  strong: boolean
  anchor: THREE.Object3D
}

let entries: Entry[] = []
let next = 1
const listeners = new Set<() => void>()
const nodes = new Map<number, HTMLElement>()

const publish = (list: Entry[]) => {
  entries = list
  for (const l of listeners) l()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Étiquette accrochée à un point de la scène. Le texte est dessiné hors du canevas par `Labels`. */
export function Tag({ at, children, strong = false }: { at: V3; children: string; strong?: boolean }) {
  const ref = useRef<THREE.Group>(null)
  useEffect(() => {
    const id = next++
    publish([...entries, { id, text: children, strong, anchor: ref.current! }])
    return () => {
      nodes.delete(id)
      publish(entries.filter((e) => e.id !== id))
    }
  }, [children, strong])
  return <group ref={ref} position={at} />
}

const point = new THREE.Vector3()

/** Suit les points à chaque image. À poser une fois dans la scène. */
export function LabelTracker() {
  useFrame(({ camera, size }) => {
    for (const { id, anchor } of entries) {
      const node = nodes.get(id)
      if (!node) continue
      anchor.getWorldPosition(point).project(camera)
      const hidden = point.z > 1 || Math.abs(point.x) > 1.1 || Math.abs(point.y) > 1.1
      const x = ((point.x + 1) / 2) * size.width
      const y = ((1 - point.y) / 2) * size.height
      node.style.visibility = hidden ? 'hidden' : 'visible'
      node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
    }
  })
  return null
}

/** La couche de texte, posée sur le canevas. */
export function Labels() {
  const list = useSyncExternalStore(subscribe, () => entries)
  const [, force] = useState(0)
  useEffect(() => force((n) => n + 1), [list])
  return (
    <div className="labels" aria-hidden="true">
      {list.map((e) => (
        <span
          key={e.id}
          className={e.strong ? 'tag tag--strong' : 'tag'}
          style={{ visibility: 'hidden' }}
          ref={(node) => {
            if (node) nodes.set(e.id, node)
          }}
        >
          {e.text}
        </span>
      ))}
    </div>
  )
}
