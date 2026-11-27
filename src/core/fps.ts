import { t } from '../i18n'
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
  /** Mesure à laquelle on s'appuie : la même carte si elle a été testée, sinon la plus proche en puissance. */
  anchor: Anchor
  /** La mesure de référence a été prise avec l'upscaling (DLSS, FSR, TSR) actif. */
  upscaled: boolean
  /** La limite du processeur est un ordre de grandeur : aucun test publié ne la chiffre pour ce processeur. */
  estimatedCap: boolean
}

const PIXELS: Record<Resolution, number> = { '1080p': 1920 * 1080, '1440p': 2560 * 1440, '4k': 3840 * 2160 }
const RES_ORDER: Resolution[] = ['1080p', '1440p', '4k']
const Q_ORDER: Quality[] = ['bas', 'moyen', 'eleve', 'ultra']

/** Quand la carte limite, les images baissent un peu moins vite que le nombre de points à dessiner. */
const RES_EXPONENT = 0.72

/**
 * Au-dessus de la carte la plus forte mesurée, les images montent moins vite que la puissance, surtout en 1080p.
 * Lu chez Notebookcheck (RTX 5090 contre 5070 Ti, puissance x1,64 dans le catalogue) : Battlefield 6 Overkill
 * x1,47 en 1080p, x1,56 en 1440p, x1,70 en 4K ; ARC Raiders Epic x1,29, x1,44, x1,62. Cyberpunk (5090 contre 5080) :
 * x1,33 en 1440p, x1,52 en 4K. D'où une pente d'environ 0,65 en 1080p, 0,8 en 1440p et 1 en 4K.
 */
const SLOPE_UP: Record<Resolution, number> = { '1080p': 0.65, '1440p': 0.8, '4k': 1 }

/** Gain d'images en baissant les réglages, ultra valant 1. Les jeux d'esport gagnent moins : leur limite est ailleurs. */
const QUALITY: Record<Genre, Record<Quality, number>> = {
  // Mesuré sur Cyberpunk 2077 (Notebookcheck, RTX 5060 et 5060 Ti) : élevé 1,12, moyen 1,35, bas 1,7 par rapport à ultra.
  aventure: { ultra: 1, eleve: 1.12, moyen: 1.35, bas: 1.7 },
  esport: { ultra: 1, eleve: 1.15, moyen: 1.35, bas: 1.6 },
  'bac-a-sable': { ultra: 1, eleve: 1.1, moyen: 1.25, bas: 1.4 },
}

const RANGE: Record<Genre, number> = { aventure: 0.18, esport: 0.22, 'bac-a-sable': 0.25 }
/** Même carte, même réglage : il ne reste que l'écart entre deux PC et deux passages du test. */
const RANGE_EXACT = 0.1

/** La même puce avec la même mémoire : une RTX 5070 blanche et une noire font les mêmes images. */
const sameCard = (a: Gpu, b: Gpu) => a.chip === b.chip && a.vram === b.vram

/** 8 Go ou moins : dans les jeux lourds, ces cartes décrochent en réglages hauts, et les mesures le montrent. */
const small = (g: Gpu) => g.vram <= 8

const gpuOf = (id: string): Gpu | undefined => {
  const p = findPart(id)
  return p?.kind === 'gpu' ? p : undefined
}
const sameCardId = (id: string, gpu: Gpu) => {
  const g = gpuOf(id)
  return !!g && g.vendor !== 'integre' && sameCard(g, gpu)
}

/** Au-delà de cet écart de puissance avec la mesure la plus proche, on ne chiffre pas : ce serait deviner. */
const DEFAULT_REACH = 3.2

interface Point {
  anchor: Anchor
  gpu: Gpu
  /** Images par seconde ramenées à la résolution et au réglage demandés. */
  fps: number
}

/** Une case de la grille résolution × réglage, telle que les mesures la donnent, avant la remise en ordre. */
interface Cell extends Omit<Estimate, 'low' | 'high'> {
  /** La carte a sa propre mesure publiée à ce réglage. */
  exact: boolean
  spread: number
}

/** Ce que donnent les mesures pour une case, sans regarder les autres réglages. */
function cell(game: Game, parts: BuildParts, res: Resolution, quality: Quality): Cell | undefined {
  if (!game.pc || game.anchors.length === 0) return undefined
  const { gpu, cpu } = parts
  if (gpu.vendor === 'integre') return undefined

  const known = game.anchors.flatMap((anchor) => {
    const g = gpuOf(anchor.gpu)
    return g && g.vendor !== 'integre' ? [{ anchor, gpu: g }] : []
  })
  // Une mesure qui bute sur le processeur du banc ne dit rien de la carte : elle sert seulement de borne.
  const pool = known.filter((p) => !p.anchor.cpuBound)

  const q = game.quality ?? QUALITY[game.genre]
  const gap = (a: Anchor) => Math.abs(RES_ORDER.indexOf(a.res) - RES_ORDER.indexOf(res)) * 3 + Math.abs(Q_ORDER.indexOf(a.quality) - Q_ORDER.indexOf(quality)) * 2
  const scale = (a: Anchor) => a.fps * (PIXELS[a.res] / PIXELS[res]) ** RES_EXPONENT * (q[quality] / q[a.quality])
  const score = Math.max(1, gpu.game)

  // Même carte, même résolution, même réglage : on rend la mesure telle que publiée, sans lissage.
  const exact = known
    .filter((p) => p.anchor.res === res && p.anchor.quality === quality && sameCard(p.gpu, gpu))
    .sort((a, b) => Number(!!a.anchor.proxy) - Number(!!b.anchor.proxy))[0]

  /** Ce que la carte donnerait d'après un groupe de mesures (même source, même réglage). */
  const fromGroup = (chosen: typeof pool, at = score): { gpuFps: number; near: Point; reach: number } => {
    // Là où les mesures montrent que les cartes à 8 Go décrochent, elles ne servent de repère qu'aux cartes à 8 Go.
    const split = game.vram8 && (quality === 'eleve' || quality === 'ultra')
    const sameClass = chosen.filter((p) => small(p.gpu) === small(gpu))
    const group: Point[] = (split && sameClass.length >= 2 ? sameClass : chosen).map((p) => ({ ...p, fps: scale(p.anchor) })).sort((a, b) => a.gpu.game - b.gpu.game)
    // La carte a été mesurée à un autre réglage : on part de sa propre mesure.
    const own = at === score && group.find((p) => sameCard(p.gpu, gpu))
    if (own) return { gpuFps: own.fps, near: own, reach: 1 }
    // Une carte plus forte ne fait jamais moins d'images qu'une plus faible : on lisse les mesures qui se contredisent.
    let top = 0
    const curve = group.map((p) => ({ ...p, fps: (top = Math.max(top, p.fps)) }))
    const below = [...curve].reverse().find((p) => p.gpu.game <= at)
    const above = curve.find((p) => p.gpu.game >= at)
    const near = [...group].sort((x, y) => Math.abs(Math.log(x.gpu.game / at)) - Math.abs(Math.log(y.gpu.game / at)))[0]!
    if (below && above && above.gpu.game > below.gpu.game) {
      const t = Math.log(at / below.gpu.game) / Math.log(above.gpu.game / below.gpu.game)
      return { gpuFps: Math.exp(Math.log(below.fps) * (1 - t) + Math.log(above.fps) * t), near, reach: 1 }
    }
    if (below) return { gpuFps: below.fps * (at / below.gpu.game) ** SLOPE_UP[res], near, reach: at / below.gpu.game }
    // Sous la carte la plus faible mesurée, c'est la carte qui limite : on suit sa puissance pleinement.
    return { gpuFps: above!.fps * (at / above!.gpu.game), near, reach: above!.gpu.game / at }
  }

  /** Le processeur ou le jeu plafonnent : les mesures ont été prises sur un processeur de référence, on ne compte sa limite qu'une fois. */
  const capped = (gpuFps: number): { fps: number; limit: Estimate['limit']; estimatedCap: boolean } => {
    let fps = gpuFps
    let limit: Estimate['limit'] = exact?.anchor.cpuBound ? 'processeur' : 'carte'
    let estimatedCap = false
    const ref = game.cpuCap && findPart(game.cpuCap.cpu)
    if (game.cpuCap && ref?.kind === 'cpu') {
      // shortcut: une seule pente (1,1) pour tous les jeux, faute de tests publiés qui la mesurent jeu par jeu.
      // Rien n'est mesuré au-dessus du processeur de référence : un processeur plus rapide n'y gagne rien de chiffré.
      const cap = game.cpuCap.fps * Math.min(1, cpu.game / ref.game) ** 1.1
      if (cap < fps) {
        fps = cap
        limit = 'processeur'
        estimatedCap = !!game.cpuCap.estimate || !game.cpuCap.source
      }
    } else if (!exact) {
      // Sans test de processeurs, les mesures qui butent sur le banc à ce réglage bornent les cartes plus fortes.
      const bench = known.filter((p) => p.anchor.cpuBound && p.anchor.res === res && p.anchor.quality === quality).map((p) => p.anchor.fps)
      const cap = bench.length ? Math.max(...bench) : Infinity
      if (cap < fps) {
        fps = cap
        limit = 'processeur'
        estimatedCap = true
      }
    }
    if (game.fpsCap && fps >= game.fpsCap * 0.97) {
      fps = Math.min(fps, game.fpsCap)
      limit = 'plafond'
    }
    return { fps, limit, estimatedCap }
  }

  const limitReach = game.reach ?? DEFAULT_REACH
  let found: ReturnType<typeof fromGroup>
  if (exact) found = { gpuFps: exact.anchor.fps, near: { ...exact, fps: exact.anchor.fps }, reach: 1 }
  else {
    if (pool.length === 0) return undefined
    // Une seule source et un seul réglage à la fois : deux testeurs n'ont ni la même scène ni le même banc.
    const options = new Map<string, typeof pool>()
    for (const p of pool) {
      const key = `${p.anchor.source.url} ${p.anchor.res} ${p.anchor.quality}`
      options.set(key, [...(options.get(key) ?? []), p])
    }
    const sorted = [...options.values()].sort((x, y) => gap(x[0]!.anchor) - gap(y[0]!.anchor) || y.length - x.length)
    found = fromGroup(sorted[0]!)
    // Mesurée à cette résolution à un autre réglage : sa propre mesure vaut mieux qu'un prolongement ou qu'une autre résolution.
    const mine = sorted.find((list) => list[0]!.anchor.res === res && list.some((p) => sameCard(p.gpu, gpu)))
    if (mine && (found.reach > 1 || sorted[0]![0]!.anchor.res !== res)) found = fromGroup(mine)
    // Trop loin de la carte au bon réglage, et rien ne plafonne : une carte voisine mesurée à un autre réglage vaut mieux.
    if (found.reach > limitReach && capped(found.gpuFps).limit === 'carte') {
      const alt = sorted.find((list) => list.some((p) => Math.max(score / p.gpu.game, p.gpu.game / score) <= limitReach))
      if (alt) {
        // Sans saut à la frontière : chaque groupe dont toutes les cartes sont trop faibles est un plancher (ce qu'il donne au bout
        // de sa portée), chaque groupe dont toutes sont trop fortes un plafond. Plancher et plafond ne font que monter avec la
        // puissance : une carte plus forte ne passe jamais sous une plus faible, quel que soit le groupe qui la chiffre.
        let floor = 0
        let ceiling = Infinity
        for (const list of sorted) {
          const hi = Math.max(...list.map((p) => p.gpu.game))
          const lo = Math.min(...list.map((p) => p.gpu.game))
          if (score > hi * limitReach) floor = Math.max(floor, fromGroup(list, hi * limitReach).gpuFps)
          else if (score * limitReach < lo) ceiling = Math.min(ceiling, fromGroup(list, lo / limitReach).gpuFps)
        }
        const next = fromGroup(alt)
        found = { ...next, gpuFps: Math.min(Math.max(next.gpuFps, floor), ceiling) }
      }
    }
  }
  const { gpuFps, near, reach } = found
  const { fps, limit, estimatedCap } = capped(gpuFps)
  // Trop loin de toute mesure : pas de chiffre, sauf si le processeur ou le jeu plafonnent de toute façon.
  if (limit === 'carte' && reach > limitReach) return undefined

  // « proche » seulement si le chiffre rendu est bien celui publié : un processeur plus lent le fait baisser.
  const basis = exact && !exact.anchor.proxy && fps === exact.anchor.fps ? 'proche' : 'estime'
  // Plus on s'éloigne d'une mesure, plus elle est ancienne ou approximative, plus la fourchette s'élargit.
  const year = Number(near.anchor.source.date.match(/(\d{4})(?!.*\d{4})/)?.[1] ?? 2026)
  const spread =
    (basis === 'proche' ? RANGE_EXACT : RANGE[game.genre]) +
    (game.caveat ? 0.12 : 0) +
    Math.min(0.25, 0.07 * Math.abs(Math.log2(reach))) +
    (year <= 2022 ? 0.07 : 0) +
    (estimatedCap ? 0.1 : 0) +
    (near.anchor.proxy ? 0.05 : 0)
  return { fps: Math.max(1, Math.round(fps)), basis, limit, anchor: near.anchor, upscaled: !!near.anchor.upscaled, estimatedCap, exact: !!exact, spread }
}

/**
 * Nombre d'images par seconde attendu, ou rien si aucune mesure publiée assez proche ne permet d'en parler.
 * Les cases voisines viennent souvent de mesures différentes : on les remet dans l'ordre, pour qu'un réglage plus
 * exigeant ou une résolution plus haute ne donne jamais plus d'images sur la même carte.
 */
export function estimate(game: Game, parts: BuildParts, res: Resolution, quality: Quality): Estimate | undefined {
  const asked = cell(game, parts, res, quality)
  if (!asked) return undefined
  const ri = RES_ORDER.indexOf(res)
  const qi = Q_ORDER.indexOf(quality)
  // Seules comptent les cases moins exigeantes et celles où la carte a sa propre mesure.
  const measured = (r: Resolution, q: Quality) => game.anchors.some((a) => a.res === r && a.quality === q && sameCardId(a.gpu, parts.gpu))
  const grid = RES_ORDER.flatMap((r, i) =>
    Q_ORDER.map((q, j) => ({ i, j, c: i === ri && j === qi ? asked : (i <= ri && j <= qi) || measured(r, q) ? cell(game, parts, r, q) : undefined })),
  )
  const cells = grid.flatMap((x) => (x.c ? [{ i: x.i, j: x.j, c: x.c }] : []))
  type At = (typeof cells)[number]
  /** a coûte moins (ou autant) que b : résolution et réglage au plus égaux. */
  const cheaper = (a: At, b: At) => a.i <= b.i && a.j <= b.j
  const exacts = cells.filter((x) => x.c.exact)
  // Une mesure publiée de la carte borne les estimations voisines : pas plus qu'à un réglage moins exigeant, pas moins qu'à un plus exigeant.
  const bounded = cells.map((x) => {
    let src = x
    for (const e of exacts) if (cheaper(x, e) && e.c.fps > src.c.fps) src = e
    for (const e of exacts) if (cheaper(e, x) && e.c.fps < src.c.fps) src = e
    return { at: x, src }
  })
  // Puis on ne garde jamais plus qu'un réglage moins exigeant ; à égalité, la case demandée ou la plus voisine.
  const here = cells.find((x) => x.c === asked)!
  const dist = (x: At) => Math.abs(x.i - ri) + Math.abs(x.j - qi)
  const { c } = bounded.filter((b) => cheaper(b.at, here)).sort((a, b) => a.src.c.fps - b.src.c.fps || dist(a.src) - dist(b.src))[0]!.src
  const own = c === asked
  return {
    fps: c.fps,
    // Sous un plafond du jeu, on ne peut pas dépasser : la fourchette se resserre vers le bas.
    low: Math.max(1, Math.round(c.fps * (c.limit === 'plafond' ? 0.93 : 1 - c.spread))),
    high: c.limit === 'plafond' ? c.fps : Math.round(c.fps * (1 + c.spread)),
    basis: own ? c.basis : 'estime',
    limit: c.limit,
    anchor: c.anchor,
    upscaled: c.upscaled,
    estimatedCap: c.estimatedCap,
  }
}

/** En mots : ce que ce nombre d'images par seconde donne à l'œil. */
export function verdict(fps: number): { label: string; tone: 'top' | 'bon' | 'juste' | 'mauvais' } {
  if (fps >= 144) return { label: t('fps.top'), tone: 'top' }
  if (fps >= 60) return { label: t('fps.good'), tone: 'bon' }
  if (fps >= 30) return { label: t('fps.ok'), tone: 'juste' }
  return { label: t('fps.bad'), tone: 'mauvais' }
}
