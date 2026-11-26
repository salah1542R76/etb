import { PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import { Component, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { play } from '../state/sound'
import { useWorkspace } from '../state/workspace'
import { Desktop } from './desktop'
import { LabelTracker, Labels } from './labels'
import { planScene, type SceneLayout } from './layout'
import { CAMERA, Rig } from './rig'
import { Room } from './room'
import { Tower } from './tower'

/** Téléphone ou petite machine : on garde la scène, on allège la lumière. */
const isSimple = () => window.matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency ?? 8) <= 4

const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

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
  const parts = useWorkspace((s) => s.build.parts)
  const gear = useWorkspace((s) => s.gear)
  const layout = useMemo(() => planScene(parts, gear), [parts, gear])
  const [simple] = useState(isSimple)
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
        dpr={simple ? [1, 1.5] : quality === 2 ? [1, 2] : quality === 1 ? [1, 1.4] : 1}
        camera={CAMERA}
        gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping }}
        onCreated={() => onReady?.()}
        onPointerMissed={(e) => {
          if (e.type === 'click' && useWorkspace.getState().step === '3d') look(null)
        }}
        aria-label="Ton setup en 3D"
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
          <EffectComposer multisampling={0} enableNormalPass={false}>
            {quality === 0 ? <></> : <N8AO aoRadius={0.9} distanceFalloff={0.8} intensity={2.1} quality="medium" halfRes />}
            <Bloom mipmapBlur intensity={0.5} luminanceThreshold={1.5} luminanceSmoothing={0.2} radius={0.62} />
            <ToneMapping mode={ToneMappingMode.NEUTRAL} />
            <SMAA />
          </EffectComposer>
        </Suspense>
        <PerformanceMonitor ms={300} iterations={8} bounds={() => [34, 120]} flipflops={2} onDecline={() => setQuality((q) => Math.max(0, q - 1))} />
        <ShadowSaver layout={layout} />
      </Canvas>
      <Labels />
    </SceneBoundary>
  )
}

/** Les ombres coûtent cher et changent peu : on ne les recalcule que pendant les mouvements. */
function ShadowSaver({ layout }: { layout: SceneLayout }) {
  const gl = useThree((s) => s.gl)
  const until = useRef(0)
  const wake = useRef(6)
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    const off = useWorkspace.subscribe(() => {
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
  const wanted = useRef(false)
  useEffect(() => {
    const go = () => {
      wanted.current = true
    }
    window.addEventListener('etabli:photo', go)
    return () => window.removeEventListener('etabli:photo', go)
  }, [])
  useFrame(() => {
    if (!wanted.current) return
    wanted.current = false
    const say = (detail: string) => window.dispatchEvent(new CustomEvent('etabli:note', { detail }))
    gl.domElement.toBlob((blob) => {
      if (!blob) return say('La photo n’a pas pu être prise')
      play('shutter')
      // Dans un cadre intégré, le navigateur refuse souvent le téléchargement : on le dit.
      if (window.top !== window.self) return say('Ouvre le site seul pour enregistrer la photo')
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = `etabli-${new Date().toISOString().slice(0, 10)}.png`
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 4000)
      say('Photo enregistrée')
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
    Object.assign(window, { scene3d: { gl, scene, camera, controls, last: { calls: 0, triangles: 0 } } })
  }, [gl, scene, camera, controls])
  useFrame(() => {
    const box = (window as unknown as { scene3d: { last: object } }).scene3d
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
      <p>La vue 3D ne peut pas s’afficher sur cet appareil. Le reste du site marche normalement.</p>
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
