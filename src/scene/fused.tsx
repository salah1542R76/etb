import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { Group } from 'three'
import { fuse } from './merge'

const ids = new WeakMap<object, number>()
let next = 1
/** Un numéro stable par objet : sert à savoir si un modèle a vraiment changé. */
export const idOf = (...things: object[]) =>
  things
    .map((t) => {
      let n = ids.get(t)
      if (!n) ids.set(t, (n = next++))
      return n
    })
    .join('.')

/**
 * Regroupe les formes fixes d'un modèle en quelques objets pour que la carte graphique les dessine d'un coup.
 * `id` doit changer dès que le modèle change : le regroupement est alors refait à neuf.
 */
export function Merge({ id, children }: { id: string; children: ReactNode }) {
  return <Fused key={id}>{children}</Fused>
}

function Fused({ children }: { children: ReactNode }) {
  const ref = useRef<Group>(null)
  useLayoutEffect(() => fuse(ref.current!), [])
  return <group ref={ref}>{children}</group>
}
