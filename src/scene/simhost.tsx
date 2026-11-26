import { useEffect, useRef } from 'react'
import { estimate } from '../core/fps'
import { findGame, type Quality } from '../core/games'
import type { Resolution } from '../core/model'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { GameSim, type Detail } from './gamesim'
import { screenRatio } from './layout'

let sim: GameSim | undefined
/** Une seule simulation, partagée entre l'écran en 3D et l'aperçu du panneau. */
export const getSim = () => (sim ??= new GameSim())

const DETAIL: Record<Quality, Detail> = { bas: 0, moyen: 1, eleve: 2, ultra: 3 }
/** Hauteur du dessin interne : plus la résolution est haute, plus l'image est fine. */
const HEIGHT: Record<Resolution, number> = { '1080p': 150, '1440p': 220, '4k': 360 }

const listeners = new Set<() => void>()
/** Pour que l'aperçu du panneau se redessine à chaque nouvelle image produite. */
export function onSimFrame(cb: () => void) {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}

/** Fait tourner la simulation tant qu'un jeu est choisi à l'étape « PC ». À monter une fois. */
export function SimDriver() {
  const game = usePlay((s) => s.game)
  const quality = usePlay((s) => s.quality)
  const chosenRes = usePlay((s) => s.res)
  const wanted = useWorkspace((s) => s.prefs.resolution)
  const parts = useWorkspace((s) => s.build.parts)
  const gear = useWorkspace((s) => s.gear)
  const step = useWorkspace((s) => s.step)
  const res = chosenRes ?? wanted
  const frame = useRef(0)

  useEffect(() => {
    const g = game ? findGame(game) : undefined
    const e = g && estimate(g, parts, res, quality)
    if (!g || step !== 'pc') return
    // Plus de mesure pour ce PC (carte changée) : on arrête, l'écran ne doit pas garder un chiffre périmé.
    if (!e) return void usePlay.getState().pick(null)
    const shape = gear.lines.find((l) => l.category === 'ecran')?.item.shape ?? {}
    const ratio = screenRatio(shape)
    const s = getSim()
    s.resize(ratio)
    const h = HEIGHT[res]
    s.set({ scene: g.scene, fps: e.fps, detail: DETAIL[quality], width: Math.round(h * ratio), height: h, accent: g.accent })
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const run = (now: number) => {
      frame.current = requestAnimationFrame(run)
      // Mouvement réduit : une image fixe, redessinée seulement quand les réglages changent.
      if (s.tick(now)) for (const cb of listeners) cb()
      if (calm) cancelAnimationFrame(frame.current)
    }
    frame.current = requestAnimationFrame(run)
    return () => cancelAnimationFrame(frame.current)
  }, [game, quality, res, parts, gear, step])

  // Quitter l'étape coupe la simulation : l'écran retrouve son fond.
  useEffect(() => {
    if (step !== 'pc') usePlay.getState().pick(null)
  }, [step])
  return null
}

/** Aperçu de la simulation dans le panneau, pour les écrans qu'on ne voit pas en 3D. */
export function SimPreview({ label }: { label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const draw = () => {
      const c = ref.current
      if (!c) return
      const from = getSim().canvas
      const w = Math.floor(from.width / 2)
      const h = Math.floor(from.height / 2)
      if (c.width !== w || c.height !== h) {
        c.width = w
        c.height = h
      }
      c.getContext('2d')!.drawImage(from, 0, 0, c.width, c.height)
    }
    draw()
    return onSimFrame(draw)
  }, [])
  return <canvas ref={ref} className="simview" role="img" aria-label={label} />
}
