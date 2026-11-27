import { bestOffer } from './composer'
import { estimate, type Estimate } from './fps'
import { GAMES, type Game, type Quality } from './games'
import { STORES, type BuildParts, type Cpu, type Gpu, type Resolution, type Store } from './model'
import { part, partsOf } from './parts'
import { search } from './search'

/** Processeur de test quand celui du PC n'est pas montré : le banc de la plupart des mesures (Notebookcheck, ComputerBase). */
export const BENCH_CPU = 'cpu-9800x3d'

/** Les cartes qu'on peut comparer : tout le catalogue, sauf la puce intégrée au processeur. */
export const cards = (): Gpu[] => partsOf('gpu').filter((g) => g.vendor !== 'integre').sort((a, b) => a.game - b.game || cheapest(a) - cheapest(b))

const cheapest = (g: Gpu) => bestOffer(g, [...STORES])?.price ?? Infinity

/** Cartes qui répondent à la recherche, de la moins puissante à la plus puissante ; toutes sans recherche. */
export function findCards(query: string): Gpu[] {
  if (!query.trim()) return cards()
  const ids = new Set(search(query, 'pc', 80).items.map((i) => i.id))
  return cards().filter((g) => ids.has(g.id))
}

/** La carte d'au-dessus : la moins chère des puces juste plus puissantes. Pour la plus forte, celle d'en dessous. */
export function nextUp(gpu: Gpu): Gpu {
  const list = cards()
  const up = list.filter((g) => g.game > gpu.game)
  if (up.length) {
    const step = up[0]!.game
    return up.filter((g) => g.game === step).sort((a, b) => cheapest(a) - cheapest(b))[0]!
  }
  return [...list].reverse().find((g) => g.game < gpu.game) ?? list[0]!
}

export interface CardPrice {
  price: number
  store: Store
  /** « neuf » : prix relevé ; « occasion » : Leboncoin ; « estimation » : prix neuf sans relevé daté. */
  label: 'neuf' | 'occasion' | 'estimation'
  /** Aucun des magasins cochés ne la vend : prix pris ailleurs. */
  outside: boolean
}

/** Meilleure offre dans les magasins cochés, comme pour le PC ; sinon la meilleure ailleurs, signalée. */
export function cardPrice(gpu: Gpu, stores: Store[]): CardPrice | undefined {
  const here = bestOffer(gpu, stores)
  const offer = here ?? bestOffer(gpu, [...STORES])
  if (!offer || offer.price <= 0) return undefined
  const label = offer.store === 'leboncoin' ? 'occasion' : offer.basis === 'releve' ? 'neuf' : 'estimation'
  return { price: offer.price, store: offer.store, label, outside: !here }
}

/** Ordre de la comparaison : les jeux les plus demandés d'abord, puis les autres de la liste des images par seconde. */
const FIRST = ['fortnite', 'cs2', 'valorant', 'cyberpunk', 'gta5', 'gta6', 'warzone']
export const compareGames = (): Game[] => {
  const list = GAMES.filter((g) => g.inFpsList)
  const rank = (g: Game) => (FIRST.includes(g.id) ? FIRST.indexOf(g.id) : FIRST.length)
  return list.map((g, i) => ({ g, i })).sort((x, y) => rank(x.g) - rank(y.g) || x.i - y.i).map((x) => x.g)
}

export interface FpsRow {
  game: Game
  a?: Estimate
  b?: Estimate
}

/** Estimations des deux cartes, jeu par jeu, avec le même processeur : seule la carte change. */
export function compareFps(parts: BuildParts, cpu: Cpu, a: Gpu, b: Gpu, res: Resolution, quality: Quality, games = compareGames()): FpsRow[] {
  const rig = (gpu: Gpu) => ({ ...parts, cpu, gpu })
  return games.map((game) => ({ game, a: estimate(game, rig(a), res, quality), b: estimate(game, rig(b), res, quality) }))
}

export interface Value {
  /** Jeux chiffrés pour les deux cartes : la moyenne ne compare que ceux-là. */
  games: number
  /** Images par seconde en moyenne sur ces jeux. */
  fps: number
  /** Euros payés par image par seconde. */
  perFps?: number
  /** Images par seconde pour 100 €. */
  per100?: number
}

/** Ce que rapporte chaque carte pour son prix, sur les seuls jeux chiffrés pour les deux. */
export function value(rows: FpsRow[], side: 'a' | 'b', price: number | undefined): Value | undefined {
  const both = rows.filter((r) => r.a && r.b)
  if (!both.length) return undefined
  const fps = both.reduce((n, r) => n + r[side]!.fps, 0) / both.length
  const priced = price !== undefined && price > 0
  return { games: both.length, fps, ...(priced ? { perFps: price / fps, per100: (fps / price) * 100 } : {}) }
}

/** Les deux cartes proposées à l'ouverture : celle du PC et celle d'au-dessus. Sans carte dédiée, les deux premières du catalogue. */
export function preselect(gpu: Gpu): [Gpu, Gpu] {
  const a = gpu.vendor === 'integre' ? cards()[0]! : gpu
  return [a, nextUp(a)]
}

/** Processeur des estimations : celui du PC s'il est montré, sinon le processeur de test. */
export const compareCpu = (parts: BuildParts, cpuShown: boolean): { cpu: Cpu; own: boolean } =>
  cpuShown ? { cpu: parts.cpu, own: true } : { cpu: part(BENCH_CPU, 'cpu'), own: false }
