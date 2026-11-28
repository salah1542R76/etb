import { bestOffer, customise } from './composer'
import { estimate, type Estimate } from './fps'
import { GAMES, type Game, type Quality } from './games'
import { DEFAULT_PREFS, STORES, type BuildParts, type Cpu, type Gpu, type Part, type Prefs, type Resolution, type Store } from './model'
import type { Preset } from './presets'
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
export function cardPrice(gpu: Part, stores: Store[]): CardPrice | undefined {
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

// --- Processeurs.

/** Les processeurs du catalogue, du moins au plus rapide en jeu. */
export const cpus = (): Cpu[] => partsOf('cpu').sort((a, b) => a.game - b.game || a.cores - b.cores)

export function findCpus(query: string): Cpu[] {
  if (!query.trim()) return cpus()
  const ids = new Set(search(query, 'pc', 80).items.map((i) => i.id))
  return cpus().filter((p) => ids.has(p.id))
}

/** À l'ouverture : celui du PC et un cran au-dessus (ou en dessous pour le plus rapide). */
export function preselectCpu(cpu: Cpu): [Cpu, Cpu] {
  const list = cpus()
  const other = list.find((p) => p.game > cpu.game) ?? [...list].reverse().find((p) => p.game < cpu.game)!
  return [cpu, other]
}

/** La carte des estimations : celle du PC, ou une carte puissante quand le PC n'en a pas. */
export const cpuTestGpu = (gpu: Gpu): Gpu => (gpu.vendor === 'integre' ? part('gpu-5080-palit', 'gpu') : gpu)

/** Même carte, deux processeurs : seuls les jeux où l'estimation change. Ailleurs, c'est la carte qui limite. */
export function compareCpuFps(parts: BuildParts, gpu: Gpu, a: Cpu, b: Cpu, res: Resolution, quality: Quality, games = compareGames()): { rows: FpsRow[]; counted: number } {
  const rig = (cpu: Cpu) => ({ ...parts, cpu, gpu })
  const all = games.map((game) => ({ game, a: estimate(game, rig(a), res, quality), b: estimate(game, rig(b), res, quality) })).filter((r) => r.a && r.b)
  return { rows: all.filter((r) => r.a!.fps !== r.b!.fps), counted: all.length }
}

// --- PC entiers.

/** Le PC qu'une config prête composerait, avec les pièces déjà à toi. */
export const presetPc = (preset: Preset, owned: Prefs['owned']) => customise({ ...DEFAULT_PREFS, ...preset.prefs, owned }, {})

/** Les images par seconde de deux PC complets, jeu par jeu. */
export function comparePcFps(a: BuildParts, b: BuildParts, res: Resolution, quality: Quality, games = compareGames()): FpsRow[] {
  return games.map((game) => ({ game, a: estimate(game, a, res, quality), b: estimate(game, b, res, quality) }))
}

