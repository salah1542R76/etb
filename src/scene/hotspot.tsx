import { useCursor } from '@react-three/drei'
import { useFrame, type ThreeElements, type ThreeEvent } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import type { Group } from 'three'
import { useWorkspace, type Focus } from '../state/workspace'
import { GEAR_LESSONS, LESSONS } from '../core/lessons'
import { isCategory, isKind } from '../core/model'
import { useLang } from '../i18n/react'
import { Tag } from './labels'
import type { V3 } from './layout'

export const ease = (dt: number, speed: number) => 1 - Math.exp(-Math.min(dt, 0.12) * speed)

/** Objet cliquable : se soulève au survol, dit son nom, emmène la caméra. */
export function Hotspot({
  id,
  name,
  label,
  lift = 0.07,
  children,
  ...props
}: { id: Exclude<Focus, null>; name: string; label: V3; lift?: number; children: ReactNode } & Omit<ThreeElements['group'], 'id' | 'name'>) {
  const ref = useRef<Group>(null)
  const hovered = useWorkspace((s) => s.hover === id)
  const focused = useWorkspace((s) => s.focus === id)
  const point = useWorkspace((s) => s.point)
  const visit = useWorkspace((s) => s.visit)
  useLang()
  // Le nom vient des leçons, dans la langue de l'interface ; `name` reste pour ce qui n'en a pas.
  const title = isKind(id) ? LESSONS[id].title : isCategory(id) ? GEAR_LESSONS[id].title : name
  useCursor(hovered)

  useFrame((_, dt) => {
    if (!ref.current) return
    const goal = hovered && !focused ? lift : 0
    ref.current.position.y += (goal - ref.current.position.y) * ease(dt, 10)
  })

  return (
    <group
      {...props}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        // Au doigt, pas de survol : l'étiquette resterait affichée après le toucher.
        if (e.pointerType !== 'touch') point(id)
      }}
      onPointerOut={() => point(null)}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 6) return
        e.stopPropagation()
        visit(id)
      }}
    >
      <group ref={ref}>{children}</group>
      {hovered && !focused && <Tag at={label}>{title}</Tag>}
    </group>
  )
}
