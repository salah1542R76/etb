import { useFrame } from '@react-three/fiber'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import * as THREE from 'three'
import type { V3 } from './layout'

interface Entry {
  id: number
  text: string
  strong: boolean
  href?: string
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

/** Étiquette accrochée à un point de la scène. Le texte est dessiné hors du canevas par `Labels`. Avec `href`, c'est un lien. */
export function Tag({ at, children, strong = false, href }: { at: V3; children: string; strong?: boolean; href?: string }) {
  const ref = useRef<THREE.Group>(null)
  useEffect(() => {
    const id = next++
    publish([...entries, { id, text: children, strong, href, anchor: ref.current! }])
    return () => {
      nodes.delete(id)
      sizes.delete(id)
      publish(entries.filter((e) => e.id !== id))
    }
  }, [children, strong, href])
  return <group ref={ref} position={at} />
}

const point = new THREE.Vector3()
/** Taille de chaque étiquette, mesurée une fois : le texte ne change pas. */
const sizes = new Map<number, { w: number; h: number }>()

/** Suit les points à chaque image. Deux étiquettes qui se chevauchent : la plus basse descend d'un cran. */
export function LabelTracker() {
  useFrame(({ camera, size }) => {
    const shown: { node: HTMLElement; x: number; y: number; w: number; h: number }[] = []
    for (const { id, anchor } of entries) {
      const node = nodes.get(id)
      if (!node) continue
      anchor.getWorldPosition(point).project(camera)
      if (point.z > 1 || Math.abs(point.x) > 1.1 || Math.abs(point.y) > 1.1) {
        node.style.visibility = 'hidden'
        continue
      }
      let box = sizes.get(id)
      if (!box && node.offsetWidth) sizes.set(id, (box = { w: node.offsetWidth, h: node.offsetHeight }))
      shown.push({ node, x: ((point.x + 1) / 2) * size.width, y: ((1 - point.y) / 2) * size.height, w: box?.w ?? 0, h: box?.h ?? 0 })
    }
    shown.sort((a, b) => a.y - b.y)
    shown.forEach((it, i) => {
      for (let tries = 0; tries < shown.length; tries++) {
        const hit = shown.slice(0, i).find((p) => Math.abs(p.x - it.x) < (p.w + it.w) / 2 + 4 && Math.abs(p.y - it.y) < (p.h + it.h) / 2 + 2)
        if (!hit) break
        it.y = hit.y + (hit.h + it.h) / 2 + 3
      }
      it.node.style.visibility = 'visible'
      it.node.style.transform = `translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px) translate(-50%, -50%)`
    })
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
      {list.map((e) => {
        const className = e.strong ? 'tag tag--strong' : 'tag'
        const ref = (node: HTMLElement | null) => {
          if (node) nodes.set(e.id, node)
        }
        // La couche est cachée aux lecteurs d'écran : le lien hors focus clavier, son double accessible vit dans l'interface.
        return e.href ? (
          <a key={e.id} className={`${className} tag--link`} href={e.href} target="_blank" rel="noopener" tabIndex={-1} style={{ visibility: 'hidden' }} ref={ref}>
            {e.text}
          </a>
        ) : (
          <span key={e.id} className={className} style={{ visibility: 'hidden' }} ref={ref}>
            {e.text}
          </span>
        )
      })}
    </div>
  )
}
