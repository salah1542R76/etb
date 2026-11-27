import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, Suspense, lazy, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { useComfort } from '../state/comfort'
import { usePlay } from '../state/play'
import { play } from '../state/sound'
import { useWorkspace } from '../state/workspace'
import { t } from '../i18n'
import { useLang } from '../i18n/react'
import { Desktop } from './desktop'
import { LabelTracker, Labels } from './labels'
import { planScene, type SceneLayout } from './layout'
import { strays } from './merge'
import { pickTier, shouldDraw } from './quality'
import { CAMERA, Rig } from './rig'
import { Room } from './room'
import { onSimFrame } from './simhost'
import { Tower } from './tower'

/** Téléphone ou petite machine : on garde la scène, on allège la lumière et le rythme. */
const readTier = () =>
  pickTier({
    coarse: window.matchMedia('(pointer: coarse)').matches,
    cores: navigator.hardwareConcurrency ?? 8,
    memory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
    calm: isCalm(),
  })

const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const TIER = readTier()
/** Demandées dès le chargement, en parallèle de la pièce, pour ne pas la retarder. */
const effects = TIER.effects ? import('./effects') : undefined
const Effects = lazy(() => effects!)

function canDraw(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    // On rend ce contexte d'essai : le navigateur n'en accorde qu'un nombre limité.
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch {
    return false
  }
}

export default function Stage({ onReady }: { onReady?: () => void }) {
  // Abonné à la langue : les étiquettes de la scène se redessinent quand elle change.
  useLang()
  const parts = useWorkspace((s) => s.build.parts)
  const gear = useWorkspace((s) => s.gear)
  const layout = useMemo(() => planScene(parts, gear), [parts, gear])
  const tier = TIER
  const { simple } = tier
  const [calm] = useState(isCalm)
  const [drawable] = useState(canDraw)
  const look = useWorkspace((s) => s.look)
  /** 2 : tout, 1 : moins de points, 0 : sans occlusion. Ne remonte pas, pour ne pas clignoter. */
  const [quality, setQuality] = useState(simple ? 0 : 2)
  const fonts = useFonts()

  if (!drawable) return <Unavailable onReady={onReady} />

  return (
    <SceneBoundary>
      <Canvas
        shadows={{ type: THREE.VSMShadowMap }}
        dpr={tier.effects ? (quality === 2 ? tier.dpr : quality === 1 ? [1, 1.4] : 1) : tier.dpr}
        camera={CAMERA}
        // Sans passes d'image, le lissage natif du navigateur remplace SMAA.
        gl={{ antialias: !tier.effects, powerPreference: 'high-performance', toneMapping: tier.effects ? THREE.NoToneMapping : THREE.NeutralToneMapping }}
        // Image à la demande : Pace règle le rythme, les commandes de caméra et React en demandent une quand ça bouge.
        frameloop="demand"
        onCreated={() => onReady?.()}
        onPointerMissed={(e) => {
          if (e.type === 'click' && useWorkspace.getState().step === '3d') look(null)
        }}
        aria-label={t('scene.setup')}
      >
        <Suspense fallback={null}>
          <Room simple={simple} calm={calm} />
          {fonts && (
            <>
              <Desktop layout={layout} />
              <Tower layout={layout} />
            </>
          )}
          <Rig layout={layout} calm={calm} />
          <LabelTracker />
          <Photo />
          {import.meta.env.DEV && <Probe />}
          {tier.effects ? <Effects quality={quality} /> : <Plain />}
        </Suspense>
        {/* Au rythme réduit d'un téléphone, la mesure croirait à une machine lente : seulement sur ordinateur. */}
        {tier.effects && <PerformanceMonitor ms={300} iterations={8} bounds={() => [34, 120]} flipflops={2} onDecline={() => setQuality((q) => Math.max(0, q - 1))} />}
        <Pace idleFps={tier.idleFps} />
        <ShadowSaver layout={layout} />
      </Canvas>
      <Labels />
    </SceneBoundary>
  )
}

/** Dessin direct, sans passes : la photo (priorité 2) prend la main sur le rendu automatique, il faut donc le faire ici. */
function Plain() {
  const gl = useThree((s) => s.gl)
  useFrame(({ scene, camera }) => gl.render(scene, camera), 1)
  return null
}

/**
 * Rythme des images. Pleine vitesse quand la personne touche la scène ou change quelque chose,
 * sinon un rythme de repos : la pièce vit encore (chat, rideaux, poussières) sans chauffer le téléphone.
 * Onglet caché : requestAnimationFrame s'arrête, la scène aussi.
 */
function Pace({ idleFps }: { idleFps: number }) {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => {
    // Les premières secondes, la caméra arrive et les ombres se posent.
    let busyUntil = performance.now() + 4000
    let last = 0
    let id = 0
    const busy = (ms: number) => () => {
      busyUntil = Math.max(busyUntil, performance.now() + ms)
    }
    const touched = busy(700)
    // Un changement lance des fondus (nuit, caméra, ombres) d'environ 2,5 s.
    const changed = busy(2600)
    // Un jeu tourne sur l'écran : chaque image de la simulation compte, pas de rythme de repos.
    const offs = [useWorkspace.subscribe(changed), useComfort.subscribe(changed), usePlay.subscribe(changed), onSimFrame(busy(120))]
    const target = gl.domElement
    const events = ['pointerdown', 'pointermove', 'wheel'] as const
    for (const e of events) target.addEventListener(e, touched, { passive: true })
    window.addEventListener('resize', changed)
    const loop = (now: number) => {
      id = requestAnimationFrame(loop)
      if (!shouldDraw(now, last, busyUntil, idleFps)) return
      last = now
      invalidate()
    }
    id = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(id)
      for (const off of offs) off()
      for (const e of events) target.removeEventListener(e, touched)
      window.removeEventListener('resize', changed)
    }
  }, [gl, invalidate, idleFps])
  return null
}

/** Les ombres coûtent cher et changent peu : on ne les recalcule que pendant les mouvements. */
function ShadowSaver({ layout }: { layout: SceneLayout }) {
  const gl = useThree((s) => s.gl)
  const until = useRef(0)
  const wake = useRef(6)
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    const off = useWorkspace.subscribe((now, before) => {
      // Le tiroir ou le panneau qui recadre la caméra ne déplace aucune ombre : sur téléphone, c'était 2,6 s d'ombres recalculées à chaque lâcher.
      if (now.insets !== before.insets && (Object.keys(now) as (keyof typeof now)[]).every((k) => k === 'insets' || now[k] === before[k])) return
      wake.current = Math.max(wake.current, 2.6)
    })
    return () => {
      off()
      gl.shadowMap.autoUpdate = true
    }
  }, [gl])
  useEffect(() => {
    wake.current = 6
  }, [layout])
  useFrame(({ clock }) => {
    if (wake.current > 0) {
      until.current = clock.elapsedTime + wake.current
      wake.current = 0
    }
    if (clock.elapsedTime < until.current) gl.shadowMap.needsUpdate = true
  })
  return null
}

/** Garde l'image de la pièce : le bouton appareil photo envoie l'ordre, on capture juste après le dessin. */
function Photo() {
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const wanted = useRef(false)
  useEffect(() => {
    const go = () => {
      wanted.current = true
      // Image à la demande : au repos, rien ne dessinerait la photo.
      invalidate()
    }
    window.addEventListener('etabli:photo', go)
    return () => window.removeEventListener('etabli:photo', go)
  }, [invalidate])
  useFrame(() => {
    if (!wanted.current) return
    wanted.current = false
    const say = (detail: string) => window.dispatchEvent(new CustomEvent('etabli:note', { detail }))
    gl.domElement.toBlob((blob) => {
      if (!blob) return say(t('scene.photoFail'))
      play('shutter')
      // Dans un cadre intégré, le navigateur refuse souvent le téléchargement : on le dit.
      if (window.top !== window.self) return say(t('scene.photoFramed'))
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `etabli-${new Date().toISOString().slice(0, 10)}.png`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 4000)
      say(t('scene.photoSaved'))
    }, 'image/png')
  }, 2)
  return null
}

/** En développement seulement : de quoi compter ce que la carte graphique dessine. */
function Probe() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const controls = useThree((s) => s.controls)
  useEffect(() => {
    gl.info.autoReset = false
    Object.assign(window, { scene3d: { gl, scene, camera, controls, last: { calls: 0, triangles: 0 }, strays: () => strays(scene) } })
  }, [gl, scene, camera, controls])
  useFrame(() => {
    // La première image peut passer avant l'effet qui crée la boîte.
    const box = (window as unknown as { scene3d?: { last: object } }).scene3d
    if (!box) return
    box.last = { calls: gl.info.render.calls, triangles: gl.info.render.triangles }
    gl.info.reset()
  }, -1)
  return null
}

/** Les textures écrivent des noms : on attend que la police soit là. */
function useFonts(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let alive = true
    const go = () => alive && setReady(true)
    Promise.race([document.fonts.load('700 40px "Schibsted Grotesk"'), new Promise((r) => setTimeout(r, 1200))]).then(go, go)
    return () => {
      alive = false
    }
  }, [])
  return ready
}

function Unavailable({ onReady }: { onReady?: () => void }) {
  useEffect(() => onReady?.(), [onReady])
  return (
    <div className="stage-note" role="status">
      <p>{t('scene.unavailable')}</p>
    </div>
  )
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override componentDidCatch(error: unknown) {
    console.error('[3D]', error)
  }
  override render() {
    return this.state.failed ? <Unavailable /> : this.props.children
  }
}
