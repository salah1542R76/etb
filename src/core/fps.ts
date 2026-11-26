import type { Anchor, Game, Genre, Quality } from './games'
import type { BuildParts, Gpu, Resolution } from './model'
import { findPart } from './parts'

export interface Estimate {
  fps: number
  /** Fourchette honnête : les estimations se trompent de quelques dizaines de pour cent. */
  low: number
  high: number
  /** « proche » : même carte, même résolution, même réglage qu'une mesure publiée. Sinon « estime ». */
  basis: 'proche' | 'estime'
  /** Ce qui limite : la carte graphique, le processeur ou le jeu lui-même. */
  limit: 'carte' | 'processeur' | 'plafond'
  /** Mesure à laquelle on s'appuie. */
  anchor: Anchor
}

const PIXELS: Record<Resolution, number> = { '1080p': 1920 * 1080, '1440p': 2560 * 1440, '4k': 3840 * 2160 }
const RES_ORDER: Resolution[] = ['1080p', '1440p', '4k']
const Q_ORDER: Quality[] = ['bas', 'moyen', 'eleve', 'ultra']

/** Quand la carte limite, les images baissent un peu moins vite que le nombre de points à dessiner. */
const RES_EXPONENT = 0.72

/** Gain d'images en baissant les réglages, ultra valant 1. Les jeux d'esport gagnent moins : leur limite est ailleurs. */
const QUALITY: Record<Genre, Record<Quality, number>> = {
  // Mesuré sur Cyberpunk 2077 (Notebookcheck, RTX 5060 et 5060 Ti) : élevé 1,12, moyen 1,35, bas 1,7 par rapport à ultra.
  aventure: { ultra: 1, eleve: 1.12, moyen: 1.35, bas: 1.7 },
  esport: { ultra: 1, eleve: 1.15, moyen: 1.35, bas: 1.6 },
  'bac-a-sable': { ultra: 1, eleve: 1.1, moyen: 1.25, bas: 1.4 },
}

const RANGE: Record<Genre, number> = { aventure: 0.18, esport: 0.22, 'bac-a-sable': 0.25 }

const gpuOf = (id: string): Gpu | undefined => {
  const p = findPart(id)
  return p?.kind === 'gpu' ? p : undefined
}

/** Peu de mémoire graphique : en 4K et en réglages hauts, les textures ne tiennent plus. */
const tight = (game: Game, gpu: Gpu, res: Resolution, quality: Quality): number => {
  if (game.genre !== 'aventure' || gpu.vram >= 12) return 1
  if (res === '4k') return quality === 'ultra' || quality === 'eleve' ? 0.72 : 0.9
  return res === '1440p' && quality === 'ultra' ? 0.92 : 1
}

/** Au-delà de cet écart de puissance avec la mesure la plus proche, on ne chiffre pas : ce serait deviner. */
const DEFAULT_REACH = 3.2

interface Point {
  anchor: Anchor
  gpu: Gpu
  /** Images par seconde ramenées à la résolution et au réglage demandés, sans le handicap de mémoire. */
  fps: number
}

/** Nombre d'images par seconde attendu, ou rien si aucune mesure publiée assez proche ne permet d'en parler. */
export function estimate(game: Game, parts: BuildParts, res: Resolution, quality: Quality): Estimate | undefined {
  if (!game.pc || game.anchors.length === 0) return undefined
  const { gpu, cpu } = parts
  if (gpu.vendor === 'integre') return undefined

  const pool = game.anchors.flatMap((anchor) => {
    const known = gpuOf(anchor.gpu)
    return known && known.vendor !== 'integre' ? [{ anchor, gpu: known }] : []
  })
  if (pool.length === 0) return undefined

  // On prend le jeu de mesures le plus proche de la demande (même résolution et même réglage si possible).
  const gap = (a: Anchor) => Math.abs(RES_ORDER.indexOf(a.res) - RES_ORDER.indexOf(res)) * 3 + Math.abs(Q_ORDER.indexOf(a.quality) - Q_ORDER.indexOf(quality)) * 2
  const best = Math.min(...pool.map((p) => gap(p.anchor)))
  const group: Point[] = pool
    .filter((p) => gap(p.anchor) === best)
    .map(({ anchor, gpu: known }) => ({
      anchor,
      gpu: known,
      fps: (anchor.fps * (PIXELS[anchor.res] / PIXELS[res]) ** RES_EXPONENT * ((game.quality ?? QUALITY[game.genre])[quality] / (game.quality ?? QUALITY[game.genre])[anchor.quality])) / tight(game, known, anchor.res, anchor.quality),
    }))
    .sort((a, b) => a.gpu.game - b.gpu.game)

  // Une carte plus forte ne fait jamais moins d'images qu'une plus faible : on lisse les mesures qui se contredisent.
  let top = 0
  for (const p of group) p.fps = top = Math.max(top, p.fps)

  // Entre deux mesures, on suit la courbe qui les relie ; au-delà, on prolonge à pente d'un pour un.
  const score = Math.max(1, gpu.game)
  const below = [...group].reverse().find((p) => p.gpu.game <= score)
  const above = group.find((p) => p.gpu.game >= score)
  let base: number
  let reach: number
  if (below && above && above.gpu.game > below.gpu.game) {
    const t = Math.log(score / below.gpu.game) / Math.log(above.gpu.game / below.gpu.game)
    base = Math.exp(Math.log(below.fps) * (1 - t) + Math.log(above.fps) * t)
    reach = 1
  } else {
    const edge = below ?? above!
    base = edge.fps * (score / edge.gpu.game)
    reach = Math.max(score / edge.gpu.game, edge.gpu.game / score)
  }
  const near = [...group].sort((a, b) => Math.abs(Math.log(a.gpu.game / score)) - Math.abs(Math.log(b.gpu.game / score)))[0]!
  const gpuFps = base * tight(game, gpu, res, quality)

  // Le processeur plafonne : les mesures ont été prises sur un processeur de référence, on ne compte sa limite qu'une fois.
  let fps = gpuFps
  let limit: Estimate['limit'] = 'carte'
  if (game.cpuCap) {
    const ref = findPart(game.cpuCap.cpu)
    if (ref?.kind === 'cpu') {
      const cap = game.cpuCap.fps * (cpu.game / ref.game) ** 1.1
      if (cap < fps) {
        fps = cap
        limit = 'processeur'
      }
    }
  }
  if (game.fpsCap && fps >= game.fpsCap * 0.97) {
    fps = Math.min(fps, game.fpsCap)
    limit = 'plafond'
  }
  // Trop loin de toute mesure : pas de chiffre, sauf si le jeu plafonne de toute façon.
  if (reach > (game.reach ?? DEFAULT_REACH) && limit !== 'plafond') return undefined

  const rounded = Math.max(1, Math.round(fps))
  // Plus on s'éloigne d'une mesure, et plus elle est ancienne, plus la fourchette s'élargit.
  const year = Number(near.anchor.source.date.match(/(\d{4})(?!.*\d{4})/)?.[1] ?? 2026)
  const spread = RANGE[game.genre] + (game.caveat ? 0.12 : 0) + Math.min(0.25, 0.07 * Math.abs(Math.log2(reach))) + (year <= 2022 ? 0.07 : 0)
  const exact = best === 0 && group.some((p) => p.gpu.id === gpu.id)
  return {
    fps: rounded,
    // Sous un plafond du jeu, on ne peut pas dépasser : la fourchette se resserre vers le bas.
    low: Math.max(1, Math.round(rounded * (limit === 'plafond' ? 0.93 : 1 - spread))),
    high: limit === 'plafond' ? rounded : Math.round(rounded * (1 + spread)),
    basis: exact ? 'proche' : 'estime',
    limit,
    anchor: near.anchor,
  }
}

/** En mots : ce que ce nombre d'images par seconde donne à l'œil. */
export function verdict(fps: number): { label: string; tone: 'top' | 'bon' | 'juste' | 'mauvais' } {
  if (fps >= 144) return { label: 'Très fluide', tone: 'top' }
  if (fps >= 60) return { label: 'Fluide', tone: 'bon' }
  if (fps >= 30) return { label: 'Jouable', tone: 'juste' }
  return { label: 'Saccadé', tone: 'mauvais' }
}
