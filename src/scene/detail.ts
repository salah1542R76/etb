import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { Kit } from './merge'
import { pickTier } from './quality'

/**
 * Téléphone ou petite machine, avec les mêmes critères que la scène (stage.tsx), lus une fois au chargement.
 * Les pièces y gardent leur silhouette mais perdent les menus détails et une partie de leurs facettes.
 */
export const LITE =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  pickTier({
    coarse: window.matchMedia('(pointer: coarse)').matches,
    cores: navigator.hardwareConcurrency ?? 8,
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    calm: false,
  }).simple

/** Nombre de facettes d'un arrondi : moitié moins sur un appareil modeste, jamais moins que `min`. */
export const facets = (seg: number, lite: boolean, min = 8) => (lite ? Math.max(Math.min(seg, min), Math.round(seg / 2)) : seg)

export const lod = (seg: number, min = 8) => facets(seg, LITE, min)

/**
 * Menus détails d'une pièce (vis, composants, ailettes) assemblés en quelques objets, sans ombre propre :
 * fondus ensuite avec les formes de même matière, ils ne coûtent presque aucun appel de dessin.
 * Le résultat se pose avec `<primitive object={...} />` et ses formes sont libérées quand il change.
 */
export function useBuilt(fill: (kit: Kit) => void, deps: unknown[]): THREE.Group {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const group = useMemo(() => {
    const kit = new Kit()
    fill(kit)
    const g = kit.build()
    for (const child of g.children) {
      child.castShadow = false
      child.receiveShadow = false
    }
    return g
  }, deps)
  useEffect(
    () => () => {
      for (const child of group.children) (child as THREE.Mesh).geometry.dispose()
    },
    [group],
  )
  return group
}
