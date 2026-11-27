import { estimate, type Estimate } from './fps'
import { findGame, type Game, type Quality } from './games'
import { hzStep } from './gearpicker'
import type { BuildParts, Resolution, Usage } from './model'

/** L'écran face au PC : ce que le PC rend dans un jeu, comparé à ce que l'écran sait afficher. */
export interface ScreenFit {
  game: Game
  quality: Quality
  res: Resolution
  hz: number
  /** Rien quand aucune mesure publiée assez proche ne permet de chiffrer. */
  est?: Estimate
  /** oui : même les scènes lourdes remplissent l'écran. presque : selon les scènes. non : l'écran attend le PC. */
  uses: 'oui' | 'presque' | 'non' | 'inconnu'
}

/** Jeux regardés sans choix de la personne : ceux de son usage. Valorant reste, même sans chiffre : on dit pourquoi. */
const DEFAULT_GAMES: Partial<Record<Usage, string[]>> = { esport: ['cs2', 'fortnite', 'valorant'] }
const FALLBACK = ['cyberpunk', 'fortnite', 'cs2']

/** En esport on joue en réglages bas pour monter les images ; ailleurs, en élevé. */
const qualityFor = (g: Game): Quality => (g.genre === 'esport' ? 'bas' : 'eleve')

/** Les jeux à comparer : celui qu'on regarde, ceux qu'on installe, sinon ceux de l'usage. Trois au plus. */
export function gamesFor(usage: Usage, picked: (string | null)[]): Game[] {
  const chosen = picked.filter((id): id is string => !!id)
  const ids = [...new Set(chosen.length ? chosen : (DEFAULT_GAMES[usage] ?? FALLBACK))]
  return ids.flatMap((id) => findGame(id) ?? []).filter((g) => g.pc).slice(0, 3)
}

export function screenFit(parts: BuildParts, hz: number, res: Resolution, games: Game[]): ScreenFit[] {
  return games.map((game) => {
    const quality = qualityFor(game)
    const est = parts.gpu.vendor === 'integre' ? undefined : estimate(game, parts, res, quality)
    const uses = !est ? 'inconnu' : est.low >= hz ? 'oui' : est.high >= hz ? 'presque' : 'non'
    return { game, quality, res, hz, est, uses }
  })
}

const QUALITY: Record<Quality, string> = { bas: 'bas', moyen: 'moyen', eleve: 'élevé', ultra: 'ultra' }
const RES: Record<Resolution, string> = { '1080p': '1080p', '1440p': '1440p', '4k': '4K' }

/** Une phrase : « 240 Hz : ton PC fait environ 190 à 230 images par seconde sur Counter-Strike 2 en 1080p bas. » */
export function fitText(f: ScreenFit): { line: string; verdict: string } {
  const where = `sur ${f.game.name} en ${RES[f.res]} ${QUALITY[f.quality]}`
  if (!f.est) return { line: `${f.game.name} : donnée indisponible`, verdict: f.game.noData ? 'Pas de mesure publiée fiable pour ce jeu.' : 'Pas de mesure publiée assez proche de ce PC.' }
  const { low, high } = f.est
  const line = `${f.hz} Hz : ton PC fait environ ${low} à ${high} images par seconde ${where}.`
  // Le jeu se bride lui-même sous la fréquence de l'écran : ni le PC ni l'écran n'y peuvent rien.
  if (f.game.fpsCap && f.game.fpsCap < f.hz) return { line, verdict: `Le jeu plafonne à ${f.game.fpsCap} images par seconde : l’écran ne servira pas en entier ici.` }
  if (f.uses === 'oui') return { line, verdict: 'Il exploite tout l’écran.' }
  if (f.uses === 'presque') return { line, verdict: 'Il l’exploite presque, selon les scènes.' }
  const enough = hzStep(high)
  return { line, verdict: enough >= 60 ? `Il n’exploite pas tout l’écran dans ce jeu : un ${enough} Hz suffirait.` : 'Il n’exploite pas tout l’écran dans ce jeu.' }
}
