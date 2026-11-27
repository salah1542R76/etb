import { CameraControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { useAssembly } from '../state/assembly'
import { useWorkspace } from '../state/workspace'
import { shotFor, type SceneLayout } from './layout'

const FOV = 28

/** Emmène la caméra là où la personne regarde, en tenant compte de la forme de l'écran. */
export function Rig({ layout, calm }: { layout: SceneLayout; calm: boolean }) {
  const ref = useRef<CameraControls>(null)
  const focus = useWorkspace((s) => s.focus)
  const exploded = useWorkspace((s) => s.exploded)
  const { left, bottom } = useWorkspace((s) => s.insets)
  const top = useTopInset()
  const { width, height } = useThree((s) => s.size)
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const first = useRef(true)
  const shift = useRef({ x: 0, y: 0, ready: false })
  // Pendant le montage en 3D, c'est la scène du montage qui cadre.
  const assembling = useAssembly((s) => s.active)

  // Le panneau couvre un côté : on décale l'image, sans la déformer.
  useFrame((_, dt) => {
    const s = shift.current
    const gx = -left / 2
    const gy = (bottom - top) / 2
    const k = s.ready ? 1 - Math.exp(-Math.min(dt, 0.1) * 6) : 1
    s.ready = true
    if (Math.abs(gx - s.x) < 0.2 && Math.abs(gy - s.y) < 0.2 && camera.view?.fullWidth === width && camera.view.fullHeight === height) return
    s.x += (gx - s.x) * k
    s.y += (gy - s.y) * k
    camera.setViewOffset(width, height, s.x, s.y, width, height)
  })

  useEffect(() => {
    const controls = ref.current
    if (!controls || assembling) return
    const { target, from, radius, span } = shotFor(focus, layout, exploded)
    const half = Math.tan((FOV * Math.PI) / 360)
    const w = Math.max(240, width - left) / height
    const h = Math.max(140, height - bottom - top) / height
    // Un cadre large et bas (la vue éclatée) se cale sur la largeur et la hauteur libres, pas sur un cercle.
    // La marge couvre la perspective : les pièces étalées sont plus près de la caméra que la tour.
    const fit = span ? Math.max(span[0] / w, span[1] / h) * 1.16 : radius / Math.min(h, w)
    const distance = (fit / half) * (focus === null ? 1.1 : 1.06)
    const dir = new THREE.Vector3(...from).normalize().multiplyScalar(distance)
    const eye = new THREE.Vector3(...target).add(dir)
    void controls.setLookAt(eye.x, Math.max(eye.y, -5.6), eye.z, ...target, !first.current && !calm)
    first.current = false
  }, [focus, exploded, layout, width, height, calm, left, bottom, top, assembling])

  return (
    <CameraControls
      ref={ref}
      makeDefault
      smoothTime={0.55}
      draggingSmoothTime={0.12}
      minDistance={2.2}
      maxDistance={58}
      minPolarAngle={0.25}
      maxPolarAngle={focus === null ? 1.5 : 1.78}
      dollySpeed={0.6}
      truckSpeed={focus === null ? 0 : 0.8}
    />
  )
}

/**
 * Hauteur couverte par la barre du haut, en pixels : la scène se cadre en dessous.
 * shortcut: mesurée ici faute de champ `top` dans les marges publiées par la coque ; à lire dans `insets` quand elle le donnera.
 */
function useTopInset(): number {
  const [top, setTop] = useState(0)
  useEffect(() => {
    const header = document.querySelector('header.top')
    if (!header) return
    const measure = () => setTop(Math.round(Math.min(header.getBoundingClientRect().bottom, window.innerHeight * 0.4)))
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(header)
    window.addEventListener('resize', measure)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])
  return top
}

export const CAMERA = { fov: FOV, near: 0.4, far: 160, position: [-6, 9, 30] as [number, number, number] }
