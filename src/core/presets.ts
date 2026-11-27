import { estimate } from './fps'
import { game, type Quality } from './games'
import { DEFAULT_PREFS, STORES, type BuildParts, type Prefs, type Resolution } from './model'

/** Ce qu'une config prête vise : un jeu, une résolution, un réglage, et parfois un nombre d'images par seconde. */
export interface Claim {
  game: string
  res: Resolution
  quality: Quality
  /** Images par seconde visées (écran 240 Hz…). Sans objectif, on affiche seulement l'estimation. */
  target?: number
}

export interface Preset {
  id: string
  label: string
  hint: string
  prefs: Partial<Prefs>
  /** Les configs prêtes de jeu : l'estimation est recalculée pour la config composée, jamais écrite à la main. */
  claim?: Claim
}

const fresh: Partial<Prefs> = {
  ...DEFAULT_PREFS,
  stores: [...STORES],
}

/** Points de départ en un geste. Chacun repart de zéro pour tenir sa promesse. */
export const PRESETS: Preset[] = [
  // Configs prêtes de jeu. Budgets choisis là où la config composée tient l'objectif d'après fps.ts (voir tests/presets.test.ts).
  { id: 'fortnite', label: 'PC Fortnite compétitif 240 FPS', hint: '1100 €, 1080p, écran 240 Hz', prefs: { ...fresh, budget: 1100, gearBudget: 700, usage: 'esport', resolution: '1080p', screen: { hz: 240 } }, claim: { game: 'fortnite', res: '1080p', quality: 'bas', target: 240 } },
  { id: 'cs2', label: 'PC CS2 compétitif', hint: '1200 €, 1080p, écran 240 Hz', prefs: { ...fresh, budget: 1200, gearBudget: 700, usage: 'esport', resolution: '1080p', screen: { hz: 240 } }, claim: { game: 'cs2', res: '1080p', quality: 'bas', target: 240 } },
  { id: 'valorant', label: 'PC Valorant 240 FPS', hint: '900 €, 1080p, écran 240 Hz', prefs: { ...fresh, budget: 900, gearBudget: 600, usage: 'esport', resolution: '1080p', screen: { hz: 240 } }, claim: { game: 'valorant', res: '1080p', quality: 'bas', target: 240 } },
  { id: 'fhd', label: 'PC gaming 1080p', hint: '900 €, 1080p', prefs: { ...fresh, budget: 900, gearBudget: 500, resolution: '1080p' }, claim: { game: 'cyberpunk', res: '1080p', quality: 'ultra', target: 60 } },
  { id: 'qhd', label: 'PC gaming 1440p', hint: '1400 €, 1440p', prefs: { ...fresh, budget: 1400, gearBudget: 800, resolution: '1440p' }, claim: { game: 'cyberpunk', res: '1440p', quality: 'ultra', target: 60 } },
  { id: 'uhd', label: 'PC gaming 4K', hint: '2200 €, 4K', prefs: { ...fresh, budget: 2200, gearBudget: 1200, resolution: '4k' }, claim: { game: 'cyberpunk', res: '4k', quality: 'ultra', target: 60 } },
  { id: 'stream', label: 'PC streaming', hint: '1800 €, Nvidia, 1080p', prefs: { ...fresh, budget: 1800, gearBudget: 1200, usage: 'stream', resolution: '1080p', gpuBrand: 'nvidia', wifi: true }, claim: { game: 'fortnite', res: '1080p', quality: 'eleve' } },
  { id: 'look', label: 'PC gaming priorité esthétique', hint: '1800 €, tout blanc, 1440p', prefs: { ...fresh, budget: 1800, gearBudget: 1000, resolution: '1440p', aesthetic: true, style: 'blanc', color: 'blanc' }, claim: { game: 'cyberpunk', res: '1440p', quality: 'ultra' } },
  { id: 'top', label: 'PC haut de gamme', hint: '3000 €, 4K, 32 Go, 2 To', prefs: { ...fresh, budget: 3000, gearBudget: 2000, resolution: '4k', minRam: 32, minStorage: 2000 }, claim: { game: 'cyberpunk', res: '4k', quality: 'ultra', target: 60 } },
  // Autres usages, sans jeu à chiffrer.
  { id: 'malin', label: 'Petit prix malin', hint: '850 €, 1080p, occasion', prefs: { ...fresh, budget: 850, gearBudget: 450, resolution: '1080p' } },
  { id: 'calme', label: 'Silencieux', hint: '1900 €, discret', prefs: { ...fresh, budget: 1900, gearBudget: 900, quiet: true, rgb: 'non', color: 'noir' } },
  { id: 'rendu', label: 'Rendu 3D', hint: '2400 €, 32 Go', prefs: { ...fresh, budget: 2400, gearBudget: 1300, usage: 'rendu3d', minRam: 32, minStorage: 2000 } },
  { id: 'creation', label: 'Création', hint: '2800 €, 2 To', prefs: { ...fresh, budget: 2800, gearBudget: 1500, usage: 'creation', minRam: 32, minStorage: 2000 } },
  { id: 'bureau', label: 'Études', hint: '500 €, simple', prefs: { ...fresh, budget: 500, gearBudget: 400, usage: 'bureau', minStorage: 500 } },
]

const QUALITY_TEXT: Record<Quality, string> = { bas: 'réglages bas', moyen: 'réglages moyens', eleve: 'réglages élevés', ultra: 'réglages ultra' }
const RES_TEXT: Record<Resolution, string> = { '1080p': '1080p', '1440p': '1440p', '4k': '4K' }

/**
 * Ce que la config composée donne pour le jeu visé, en clair : toujours une estimation calculée par fps.ts,
 * jamais un chiffre écrit à la main. Dit franchement quand l'objectif n'est pas atteint ou que les mesures manquent.
 */
export function claimText(claim: Claim, parts: BuildParts): string {
  const g = game(claim.game)
  const head = `${g.name}, ${RES_TEXT[claim.res]}, ${QUALITY_TEXT[claim.quality]}`
  const goal = claim.target ? `objectif ${claim.target} FPS` : ''
  if (g.noData) return `${head} : pas de mesure récente, FPS non chiffrés${goal ? ` ; ${goal} impossible à vérifier` : ''}.`
  const e = estimate(g, parts, claim.res, claim.quality)
  if (!e) return `${head} : donnée indisponible pour cette carte graphique${goal ? ` ; ${goal} impossible à vérifier` : ''}.`
  const text = `${head} : environ ${e.low}-${e.high} FPS, estimation${e.upscaled ? ' (mesures avec upscaling)' : ''}.`
  if (!claim.target) return text
  if (e.low >= claim.target) return `${text} Objectif ${claim.target} FPS atteint.`
  if (e.fps >= claim.target) return `${text} Objectif ${claim.target} FPS atteint d’après l’estimation, sans marge : le bas de la fourchette est en dessous.`
  return `${text} Objectif ${claim.target} FPS pas atteint par cette config.`
}
