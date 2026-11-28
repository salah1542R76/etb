import { t } from '../i18n'
import { issues, neededWatts, weakVrm, type Issue } from './compat'
import {
  DEFAULT_PREFS,
  KINDS,
  STORES,
  type Board,
  type Build,
  type BuildParts,
  type Case,
  type Cooler,
  type Cpu,
  type Gpu,
  type Item,
  type Kind,
  type Line,
  type Part,
  type PartOf,
  type Prefs,
  type Psu,
  type Ram,
  type Ssd,
  type Store,
} from './model'
import { colorOf, finishReserve, litStyle, plainStyle } from './finish'
import { LESSONS } from './lessons'
import { findPart, partsOf } from './parts'
import { ownedParts } from './owned'

/** Magasin choisi par la personne pour une pièce donnée. */
export type StoreChoice = Record<string, Store>

/** Pièces dont l'usure ne se voit pas : neuves dès qu'un magasin de neuf est coché. */
const PREFER_NEW: Kind[] = ['psu', 'ssd']
/** La pompe d'un refroidissement liquide s'use aussi sans prévenir. */
const wornUnseen = (item: Item & { kind?: Kind; type?: string }) => (item.kind !== undefined && PREFER_NEW.includes(item.kind)) || item.type === 'aio'

const activeStores = (stores: Store[]): Store[] => (stores.length ? stores : [...STORES])

export function bestOffer(item: Item & { kind?: Kind; type?: string }, stores: Store[], choice?: Store) {
  const sold = activeStores(stores).flatMap((store) => {
    const offer = item.offers[store]
    return offer ? [{ store, ...offer }] : []
  })
  const chosen = sold.find((o) => o.store === choice)
  if (chosen) return chosen
  const fresh = wornUnseen(item) ? sold.filter((o) => o.store !== 'leboncoin') : []
  const pool = fresh.length ? fresh : sold
  return pool.reduce<(typeof pool)[number] | undefined>((best, o) => (best && best.price <= o.price ? best : o), undefined)
}

// --- Goûts, exprimés en euros : ce qu'on accepte de payer en plus pour les respecter.

const LOOK_VALUE: Record<Kind, number> = { case: 90, gpu: 150, cooler: 45, board: 70, ram: 90, psu: 26, cpu: 0, ssd: 0 }
const RGB_VALUE: Partial<Record<Kind, number>> = { case: 22, cooler: 22, ram: 26, gpu: 12, board: 8 }
const BRAND_VALUE: Record<Kind, number> = { case: 70, gpu: 90, board: 60, cooler: 35, psu: 25, ram: 35, ssd: 25, cpu: 0 }

/** Marques voulues pour une pièce : celles nommées pour elle, puis celles dites sans pièce. */
const wantedBrands = (prefs: Prefs, kind: Kind) => [...(prefs.brands?.[kind] ?? []), ...(prefs.brands?.all ?? [])]

function taste(p: Part, prefs: Prefs): number {
  let euros = 0
  if (prefs.color !== 'indifferent') {
    if (p.look === prefs.color) euros += LOOK_VALUE[p.kind]
    else if (p.look === 'neutre') euros += LOOK_VALUE[p.kind] * 0.4
  }
  const rgb = RGB_VALUE[p.kind] ?? 0
  if (prefs.rgb === 'oui' && p.rgb) euros += rgb
  if (prefs.rgb === 'non' && p.rgb) euros -= rgb
  if (wantedBrands(prefs, p.kind).includes(p.brand)) euros += BRAND_VALUE[p.kind]
  if (prefs.avoidBrands?.includes(p.brand)) euros -= BRAND_VALUE[p.kind]
  if (prefs.quiet) {
    if (p.kind === 'cooler') euros += p.quiet * 16
    if (p.kind === 'case' && p.style === 'silence') euros += 60
    if (p.kind === 'psu') euros += (p.tier - 1) * 8
  }
  return euros + looks(p, prefs)
}

// --- Esthétique (ajout) : prioritaire, ce qui se voit derrière la vitre pèse plus lourd, toujours en euros.
// Rien ne filtre : la compatibilité et le budget restent vérifiés par la recherche, seul le classement change.

/** Ce que vaut l'esthétique en plus des goûts de base. Zéro quand elle n'est pas prioritaire. */
function looks(p: Part, prefs: Prefs): number {
  if (!prefs.aesthetic) return 0
  const color = colorOf(prefs)
  const lit = litStyle(prefs)
  const plain = plainStyle(prefs)
  const premium = prefs.style === 'premium'
  let euros = 0
  // La couleur pèse 1,75 fois plus : les goûts de base la comptent une fois, ici le reste (tout ici si seul le style l'a fixée).
  // Au-delà, un PC tout blanc sacrifiait trop de puissance pour une seule pièce assortie de plus.
  if (color !== 'indifferent') {
    const times = prefs.color === 'indifferent' ? 1.75 : 0.75
    if (p.look === color) euros += LOOK_VALUE[p.kind] * times
    else if (p.look === 'neutre') euros += LOOK_VALUE[p.kind] * 0.4 * times
  }
  const rgb = RGB_VALUE[p.kind] ?? 0
  if (p.rgb && lit) euros += rgb * 1.5
  if (p.rgb && plain) euros -= rgb
  switch (p.kind) {
    case 'case':
      // Une vitre montre le PC ; une chambre arrière cache l'alimentation et les câbles.
      if (p.style === 'panoramique') euros += plain ? 15 : 45
      else if (p.style === 'vitre') euros += 25
      else if (p.style === 'bois') euros += plain || premium ? 30 : 0
      if (p.chamber) euros += 25
      if (lit && p.rgb) euros += p.fans * 4
      break
    case 'cooler':
      // L'écran de la pompe et le liquide se voient de loin ; un style sobre s'en passe.
      if (p.lcd && !plain) euros += lit || premium ? 40 : 15
      if (p.type === 'aio' && !plain) euros += lit || premium ? 20 : 10
      break
    case 'gpu':
      if (p.rgb && premium) euros += 15
      break
    case 'ram':
      if (p.rgb && (lit || premium)) euros += 20
      break
    case 'board':
      if (premium) euros += p.tier * 10
      break
    case 'psu':
      // Des câbles détachables : seuls ceux qui servent passent derrière la vitre.
      euros += p.modular ? 15 : 0
      if (premium) euros += p.tier * 5
      break
  }
  return euros
}

/** Ce que vaut une couleur unie quand aucune n'est imposée : chaque pièce visible assortie au boîtier. */
const TOGETHER = 25
const matches = (box: Case, p: Part) => p.look === box.look || p.look === 'neutre'

/** Pièces visibles assorties au boîtier, en euros. Seulement en esthétique prioritaire sans couleur visée (sinon la couleur s'en charge). */
function together(prefs: Prefs, box: Case, cooler: Cooler, gpu: Gpu, board: Board, ram: Ram): number {
  if (!prefs.aesthetic || colorOf(prefs) !== 'indifferent') return 0
  return (+matches(box, cooler) + +matches(box, gpu) + +matches(box, board) + +matches(box, ram)) * TOGETHER
}

/** Pièces visibles qui n'ont pas la couleur demandée. */
export function colorGaps(parts: BuildParts, color: Prefs['color'], owned: Partial<BuildParts> = {}): Kind[] {
  if (color === 'indifferent') return []
  return (['case', 'gpu', 'cooler', 'board', 'ram'] as const).filter((k) => !owned[k] && parts[k].look !== color && parts[k].look !== 'neutre')
}

// --- Puissance selon l'usage.

const GPU_SHARE = { '1080p': 0.6, '1440p': 0.7, '4k': 0.8 } as const

/**
 * Une carte graphique très au-dessus du processeur attend après lui : au-delà d'un seuil, elle ne rend
 * qu'un tiers de sa puissance en plus. Plus la définition monte, plus chaque image demande à la carte
 * et moins au processeur : le seuil monte avec. Une carte plus forte ne fait jamais moins bien.
 */
const BALANCE = { esport: 0.6, '1080p': 0.72, '1440p': 0.85, '4k': 1 } as const
const useful = (cpu: Cpu, gpu: Gpu, limit: number) => {
  const cap = cpu.game * limit
  return gpu.game <= cap ? gpu.game : cap + (gpu.game - cap) / 3
}

function power(cpu: Cpu, gpu: Gpu, ram: Pick<Ram, 'gb'>, prefs: Prefs): number {
  const ramBoost = (by16: number, by32: number, by64: number) => (ram.gb >= 64 ? by64 : ram.gb >= 32 ? by32 : by16)
  // Quatre cœurs saccadent dans les jeux récents : la moyenne tient, pas les images les plus lentes.
  const few = cpu.cores < 6 ? 0.9 : 1
  // Le cache 3D aide surtout les images les plus lentes, que la moyenne de l'indice montre mal : léger bonus estimé, pour départager.
  const cache = cpu.name.includes('X3D') ? 1.02 : 1
  switch (prefs.usage) {
    case 'jeux': {
      const share = GPU_SHARE[prefs.resolution]
      const vram = prefs.resolution === '1080p' || gpu.vram >= 12 || gpu.vram === 0 ? 1 : prefs.resolution === '4k' ? 0.88 : 0.95
      // 64 Go ne rendent pas plus d'images que 32 Go : on ne les paie pas pour jouer.
      return useful(cpu, gpu, BALANCE[prefs.resolution]) ** share * cpu.game ** (1 - share) * vram * ramBoost(1, 1.04, 1.04) * few * cache
    }
    case 'esport': {
      // Les jeux compétitifs tournent à des centaines d'images par seconde : c'est le processeur qui limite.
      return useful(cpu, gpu, BALANCE.esport) ** 0.42 * cpu.game ** 0.58 * ramBoost(1, 1.04, 1.04) * few * cache
    }
    case 'stream': {
      const encoder = gpu.vendor === 'nvidia' ? 1.04 : 1
      return useful(cpu, gpu, BALANCE[prefs.resolution]) ** 0.55 * cpu.game ** 0.22 * cpu.work ** 0.23 * encoder * ramBoost(0.97, 1.05, 1.06) * few
    }
    // Montage, rendu et IA saturent 16 Go : avec une mémoire hors de prix, il faut que 32 Go pèsent vraiment.
    case 'creation':
      return gpu.work ** 0.42 * cpu.work ** 0.58 * ramBoost(0.8, 1, 1.07)
    case 'rendu3d':
      // Un rendu 3D tient en mémoire graphique : en dessous de 12 Go, les scènes lourdes plantent.
      return (gpu.work * (gpu.vram >= 16 ? 1.12 : gpu.vram >= 12 ? 1 : 0.7)) ** 0.55 * cpu.work ** 0.45 * ramBoost(0.75, 1, 1.08)
    case 'ia':
      // En IA locale, la mémoire graphique décide des modèles qui tiennent, et sa bande passante de la vitesse :
      // une RTX 3090 24 Go y vaut mieux qu'une carte récente à 16 Go, plus rapide en calcul pur.
      return (gpu.work ** 0.5 * (gpu.vram / 16)) ** 0.8 * cpu.work ** 0.2 * ramBoost(0.8, 1, 1.06)
    case 'bureau':
      return Math.min(cpu.work, 42)
  }
}

// --- Outils de choix.

interface Priced<P extends Part> {
  p: P
  price: number
  store: Store
  /** Prix moins ce que valent les goûts. */
  cost: number
}

function priced<K extends Kind>(kind: K, prefs: Prefs, keep: (p: PartOf<K>) => boolean = () => true): Priced<PartOf<K>>[] {
  return partsOf(kind).flatMap((p) => {
    const offer = bestOffer(p, prefs.stores)
    if (!offer || !keep(p)) return []
    return [{ p, price: offer.price, store: offer.store, cost: offer.price - taste(p, prefs) }]
  })
}

const cheapest = <P extends Part>(list: Priced<P>[]): Priced<P> | undefined =>
  list.reduce<Priced<P> | undefined>((best, x) => (best && best.cost <= x.cost ? best : x), undefined)

/** Garde le filtre s'il laisse au moins un choix, sinon l'abandonne. */
const ifAny = <T>(list: T[], keep: (x: T) => boolean): T[] => {
  const kept = list.filter(keep)
  return kept.length ? kept : list
}

function normalise(prefs: Prefs): Prefs {
  const budget = Number.isFinite(prefs.budget) && prefs.budget > 0 ? Math.min(prefs.budget, 20000) : prefs.budget === Infinity ? 20000 : 0
  return { ...DEFAULT_PREFS, ...prefs, budget, stores: activeStores(prefs.stores) }
}

function toBuild(parts: BuildParts, prefs: Prefs, choice: StoreChoice = {}): Build {
  const mine = ownedParts(prefs)
  const lines: Line[] = KINDS.map((kind) => {
    const p = parts[kind]
    // Déjà à toi : 0 €, hors liste d'achat.
    if (mine[kind]?.id === p.id) return { part: p, store: STORES[0], price: 0, basis: 'releve', owned: true }
    const offer = bestOffer(p, prefs.stores, choice[p.id]) ?? bestOffer(p, [...STORES])!
    return { part: p, store: offer.store, price: offer.price, basis: offer.basis }
  })
  const total = Math.round(lines.reduce((n, l) => n + l.price, 0) * 100) / 100
  const { budget } = normalise(prefs)
  return { parts, lines, total, missing: Math.max(0, Math.round((total - budget) * 100) / 100), power: power(parts.cpu, parts.gpu, parts.ram, prefs) }
}

/** Le ventirad fourni n'existe pas avec un processeur AliExpress, vendu sans boîte. */
const stockAllowed = (cpu: Priced<Cpu>, c: Cooler) => c.type !== 'fourni' || (cpu.p.boxedCooler && cpu.store !== 'aliexpress')

/** Compatible, et refroidi pour de vrai. */
function sound(p: BuildParts, prefs: Prefs, choice: StoreChoice): boolean {
  if (issues(p).some((i) => !stuck(i, prefs))) return false
  return p.cooler.type !== 'fourni' || bestOffer(p.cpu, prefs.stores, choice[p.cpu.id])?.store !== 'aliexpress'
}

const cools = (cpu: Cpu, c: Cooler) => (c.type === 'fourni' ? cpu.boxedCooler : c.tdp >= cpu.watts * 1.2)

interface Pools {
  cpus: Priced<Cpu>[]
  gpus: Priced<Gpu>[]
  boards: Priced<Board>[]
  rams: Priced<Ram>[]
  ssds: Priced<Ssd>[]
  psus: Priced<Psu>[]
  cases: Priced<Case>[]
  coolers: Priced<Cooler>[]
}

function pools(prefs: Prefs): Pools {
  // Une marque nommée pour une pièce l'impose quand elle existe ; une marque refusée disparaît si on peut s'en passer.
  const brand = <P extends Part>(list: Priced<P>[]): Priced<P>[] => {
    const kind = list[0]?.p.kind
    const named = kind ? (prefs.brands?.[kind] ?? []) : []
    const kept = ifAny(list, (x) => !prefs.avoidBrands?.includes(x.p.brand))
    return named.length ? ifAny(kept, (x) => named.includes(x.p.brand)) : kept
  }
  let cases = priced('case', prefs)
  if (prefs.compact) cases = ifAny(cases, (x) => x.p.fits.length === 1)
  if (prefs.color !== 'indifferent') cases = ifAny(cases, (x) => x.p.look === prefs.color)
  let boards = priced('board', prefs)
  if (prefs.wifi) boards = ifAny(boards, (x) => x.p.wifi)
  if (prefs.compact) boards = ifAny(boards, (x) => x.p.size === 'mATX')
  let cpus = priced('cpu', prefs)
  if (prefs.cpuBrand !== 'indifferent') cpus = ifAny(cpus, (x) => x.p.vendor === prefs.cpuBrand)
  let gpus = priced('gpu', prefs)
  // La puce demandée passe avant la marque, sauf si la marque choisie depuis la contredit.
  if (prefs.gpuChip) gpus = ifAny(gpus, (x) => x.p.chip === prefs.gpuChip && (prefs.gpuBrand === 'indifferent' || x.p.vendor === prefs.gpuBrand))
  if (prefs.gpuBrand !== 'indifferent' && prefs.usage !== 'bureau') gpus = ifAny(gpus, (x) => x.p.vendor === prefs.gpuBrand)
  else if (prefs.usage !== 'bureau') gpus = ifAny(gpus, (x) => x.p.vendor !== 'integre')
  // Les sockets sans carte mère dans les magasins cochés ne servent à rien.
  const sockets = new Set(boards.map((x) => x.p.socket))
  cpus = ifAny(cpus, (x) => sockets.has(x.p.socket))
  // Un PC de bureau affiche l'image avec son processeur : une carte graphique n'y ajoute que du bruit et des watts.
  if (prefs.usage === 'bureau') {
    const apus = cpus.filter((x) => x.p.igpu)
    const none = gpus.filter((x) => x.p.vendor === 'integre')
    if (apus.length && none.length) [cpus, gpus] = [apus, none]
  }
  return keepOwned(prefs, {
    cpus: brand(cpus),
    gpus: brand(gpus),
    boards: brand(boards),
    rams: brand(ifAny(priced('ram', prefs), (x) => x.p.gb >= prefs.minRam)),
    ssds: brand(ifAny(priced('ssd', prefs), (x) => x.p.gb >= prefs.minStorage)),
    psus: brand(priced('psu', prefs)),
    cases: brand(cases),
    coolers: brand(prefs.cooling === 'indifferent' ? priced('cooler', prefs) : ifAny(priced('cooler', prefs), (x) => (x.p.type === 'aio') === (prefs.cooling === 'liquide'))),
  })
}

// --- Déjà à toi : début. Une pièce qu'on a déjà est la seule proposée pour sa place, à 0 €.

const POOL_OF = { cpu: 'cpus', gpu: 'gpus', board: 'boards', ram: 'rams', ssd: 'ssds', psu: 'psus', case: 'cases', cooler: 'coolers' } as const satisfies Record<Kind, keyof Pools>

function keepOwned(prefs: Prefs, pool: Pools): Pools {
  const mine = ownedParts(prefs)
  const out = { ...pool }
  for (const kind of KINDS) {
    const p = mine[kind]
    if (p) Object.assign(out, { [POOL_OF[kind]]: [{ p, price: 0, store: STORES[0], cost: 0 }] })
  }
  // Au bureau on retire les cartes graphiques ; un processeur à soi sans puce graphique en a pourtant besoin.
  if (mine.cpu && !mine.gpu && !mine.cpu.igpu && out.gpus.every((x) => x.p.vendor === 'integre')) out.gpus = priced('gpu', prefs, (g) => g.vendor !== 'integre')
  return out
}

/** La puissance demandée dépend aussi du processeur, même si l’alerte ne cite que carte graphique et alimentation. */
const deps = (i: Issue): Kind[] => (i.code === 'watts' ? [...i.kinds, 'cpu'] : i.kinds)

/** Conflit entre pièces qu'on a déjà toutes les deux : rien à réparer ici, il est signalé à part (ownedcheck.ts). */
const stuck = (i: Issue, prefs: Prefs) => {
  const mine = ownedParts(prefs)
  return i.kinds.every((k) => mine[k])
}

/** Sans combinaison possible autour des pièces à soi : la config la plus proche qui les garde. */
function withOwned(parts: BuildParts, prefs: Prefs, choice: StoreChoice): BuildParts {
  const mine = ownedParts(prefs)
  const draft = { ...parts, ...mine }
  return repair(draft, new Set(KINDS.filter((k) => mine[k])), prefs, choice) ?? draft
}

/**
 * Deux pièces à soi qui ne vont pas ensemble : on compose comme si l'une d'elles manquait, puis on la remet.
 * Le reste profite du budget au lieu de tomber sur la config la moins chère, et le conflit reste signalé.
 */
function aroundConflict(prefs: Prefs, choice: StoreChoice): BuildParts | undefined {
  const mine = ownedParts(prefs)
  for (const kind of REPAIR_ORDER) {
    if (!mine[kind]) continue
    const owned = { ...prefs.owned }
    delete owned[kind]
    const next = compose({ ...prefs, owned }, choice)
    if (next.missing === 0) return withOwned(next.parts, prefs, choice)
  }
  return undefined
}
// --- Déjà à toi : fin

interface Candidate {
  parts: BuildParts
  price: number
  score: number
}

/** Ce que coûte, en part de puissance, le fait de dépenser tout le budget. */
const THRIFT = 0.06

function search(prefs: Prefs, pool: Pools, limit: number): { best?: Candidate; cheapest?: Candidate } {
  let best: Candidate | undefined
  let low: Candidate | undefined
  const ssd = cheapest(pool.ssds)
  if (!ssd) return {}
  // Les goûts pèsent dans le score comme un gain de puissance, à budget donné.
  const tasteWeight = 1 / Math.max(900, Math.min(limit, 4000))
  const gbs = [...new Set(pool.rams.map((x) => x.p.gb))].sort((a, b) => a - b)

  for (const cpu of pool.cpus) {
    // Plateforme : la meilleure paire carte mère et mémoire, par format et par capacité.
    const platforms: { board: Priced<Board>; ram: Priced<Ram>; cost: number; price: number }[] = []
    for (const gb of gbs)
      for (const size of ['mATX', 'ATX'] as const) {
        let found: (typeof platforms)[number] | undefined
        for (const board of pool.boards) {
          if (board.p.socket !== cpu.p.socket || board.p.size !== size) continue
          if (weakVrm(cpu.p, board.p)) continue
          const ram = cheapest(pool.rams.filter((x) => x.p.gb === gb && x.p.type === board.p.ram))
          if (!ram) continue
          const cost = board.cost + ram.cost
          if (!found || cost < found.cost) found = { board, ram, cost, price: board.price + ram.price }
        }
        if (found) platforms.push(found)
      }
    if (!platforms.length) continue
    const coolers = pool.coolers.filter((c) => cools(cpu.p, c.p) && stockAllowed(cpu, c.p))
    const shells = pool.cases.flatMap((box) => {
      const cool = cheapest(coolers.filter((c) => (c.p.rad ? c.p.rad <= box.p.radMax : c.p.height <= box.p.coolerMax)))
      return cool ? [{ box, cool, cost: box.cost + cool.cost, price: box.price + cool.price }] : []
    })

    for (const gpu of pool.gpus) {
      if (gpu.p.vendor === 'integre' && !cpu.p.igpu) continue
      const watts = neededWatts(cpu.p, gpu.p)
      const psu = cheapest(pool.psus.filter((x) => x.p.watts >= watts))
      if (!psu) continue
      for (const pf of platforms) {
        let shell: (typeof shells)[number] | undefined
        let shellCost = Infinity
        for (const s of shells) {
          if (s.box.p.gpuMax < gpu.p.length || !s.box.p.fits.includes(pf.board.p.size)) continue
          // Esthétique : un boîtier assorti à la carte graphique et à la plateforme coûte moins dans le classement.
          const cost = s.cost - together(prefs, s.box.p, s.cool.p, gpu.p, pf.board.p, pf.ram.p)
          if (cost < shellCost) [shell, shellCost] = [s, cost]
        }
        if (!shell) continue
        const price = cpu.price + gpu.price + pf.price + shell.price + psu.price + ssd.price
        const make = (score: number): Candidate => ({
          price,
          score,
          parts: { cpu: cpu.p, cooler: shell!.cool.p, board: pf.board.p, ram: pf.ram.p, gpu: gpu.p, ssd: ssd.p, psu: psu.p, case: shell!.box.p },
        })
        if (!low || price < low.price) low = make(0)
        if (price > limit) continue
        const euros = [gpu, pf.board, pf.ram, shell.box, shell.cool, psu].reduce((n, x) => n + (x.price - x.cost), 0) + together(prefs, shell.box.p, shell.cool.p, gpu.p, pf.board.p, pf.ram.p)
        // À puissance presque égale, la moins chère gagne : ce qui reste va au confort, pas à 1 % de puissance.
        const thrift = prefs.usage === 'bureau' ? price * 9e-4 : (THRIFT * price) / limit
        const score = Math.log(power(cpu.p, gpu.p, pf.ram.p, prefs)) + euros * tasteWeight - thrift
        if (!best || score > best.score) best = make(score)
      }
    }
  }
  return { best, cheapest: low }
}

// --- Confort : ce qui reste du budget améliore les pièces qui ne changent pas la puissance.

function comfort(p: Part, prefs: Prefs): number {
  const own = taste(p, prefs)
  switch (p.kind) {
    case 'ssd':
      return own + (p.gb >= 4000 ? 300 : p.gb >= 2000 ? 230 : p.gb >= 1000 ? 150 : 0) + p.gen * 6
    case 'board':
      return own + p.tier * 14 + (p.wifi ? 30 : 0)
    case 'cooler':
      return own + p.quiet * 14 + (p.type === 'aio' ? 10 : 0) + Math.min(p.tdp, 250) / 12
    case 'psu':
      return own + p.tier * 14 + (p.modular ? 8 : 0)
    case 'case':
      return own + p.fans * 7 + (p.style === 'silence' && prefs.quiet ? 20 : 0)
    case 'ram':
      return own + p.mhz / 120
    // Des cœurs en plus servent à tout ce qui tourne à côté du jeu ; jamais au prix d'images en moins (vérifié plus bas).
    case 'cpu':
      return own + p.work * 1.5
    default:
      return own
  }
}

function spendLeftover(parts: BuildParts, prefs: Prefs, pool: Pools, limit: number): BuildParts {
  let current = parts
  const mine = ownedParts(prefs)
  // Déjà à toi : 0 €. Une pièce générique n'a aucune offre, son prix infini casserait chaque garde du budget.
  const price = (p: Part) => (mine[p.kind]?.id === p.id ? 0 : (bestOffer(p, prefs.stores)?.price ?? Infinity))
  const total = (b: BuildParts) => KINDS.reduce((n, k) => n + price(b[k]), 0)
  /** Un processeur plus gourmand peut demander une alimentation ou un refroidissement plus forts : on les ajoute au prix. */
  const fix = (b: BuildParts): BuildParts | undefined => {
    let out = b
    const watts = neededWatts(out.cpu, out.gpu)
    if (out.psu.watts < watts) {
      const psu = cheapest(pool.psus.filter((x) => x.p.watts >= watts))
      if (!psu) return undefined
      out = { ...out, psu: psu.p }
    }
    // Le ventirad fourni n'existe pas avec un processeur AliExpress, vendu sans boîte.
    if (!cools(out.cpu, out.cooler) || (out.cooler.type === 'fourni' && bestOffer(out.cpu, prefs.stores)?.store === 'aliexpress')) {
      const { cpu, case: box } = out
      const cool = cheapest(pool.coolers.filter((c) => c.p.type !== 'fourni' && cools(cpu, c.p) && (c.p.rad ? c.p.rad <= box.radMax : c.p.height <= box.coolerMax)))
      if (!cool) return undefined
      out = { ...out, cooler: cool.p }
    }
    return sound(out, prefs, {}) ? out : undefined
  }
  for (let round = 0; round < 12; round++) {
    const spent = total(current)
    // Plus l'argent dort, plus une amélioration modeste se justifie : un gros budget doit servir, sans rien retirer à la puissance.
    const bar = prefs.usage === 'bureau' ? 0.42 : 0.42 * Math.min(1, 500 / Math.max(limit - spent, 1))
    let pick: { next: BuildParts; ratio: number } | undefined
    const tryPart = <K extends Kind>(kind: K, list: Priced<PartOf<K>>[]) => {
      const now = current[kind]
      for (const x of list) {
        if (x.p.id === now.id) continue
        const p: Part = x.p
        if (p.kind === 'cooler' && p.type === 'fourni') continue
        const next = fix({ ...current, [kind]: x.p } as BuildParts)
        if (!next) continue
        const delta = total(next) - spent
        const gain =
          KINDS.reduce((n, k) => n + comfort(next[k], prefs) - comfort(current[k], prefs), 0) +
          together(prefs, next.case, next.cooler, next.gpu, next.board, next.ram) -
          together(prefs, current.case, current.cooler, current.gpu, current.board, current.ram)
        if (gain <= 0 || delta <= 0.01 || spent + delta > limit) continue
        const ratio = gain / delta
        if (ratio < bar || (pick && ratio <= pick.ratio)) continue
        if (power(next.cpu, next.gpu, next.ram, prefs) < power(current.cpu, current.gpu, current.ram, prefs)) continue
        pick = { next, ratio }
      }
    }
    // Au bureau, rien d'autre ne se sent : au plus 1 To de stockage, le reste du budget reste dans la poche.
    if (prefs.usage === 'bureau') tryPart('ssd', pool.ssds.filter((x) => x.p.gb <= Math.max(1000, prefs.minStorage)))
    else {
      tryPart('ssd', pool.ssds)
      tryPart('board', pool.boards)
      tryPart('cooler', pool.coolers)
      tryPart('psu', pool.psus)
      tryPart('case', pool.cases)
      tryPart('ram', pool.rams)
      tryPart('cpu', pool.cpus)
    }
    if (!pick) break
    current = pick.next
  }
  return current
}

/** Les processeurs et cartes graphiques que le moteur envisage pour ces réglages (marques, magasins, pièces à soi). */
export function pickable(input: Prefs): { cpus: { part: Cpu; price: number }[]; gpus: { part: Gpu; price: number }[] } {
  const pool = pools(normalise(input))
  return { cpus: pool.cpus.map((x) => ({ part: x.p, price: x.price })), gpus: pool.gpus.map((x) => ({ part: x.p, price: x.price })) }
}

/** La config complète autour d'un processeur et d'une carte graphique imposés, dans le budget. Rien si ça ne rentre pas. */
export function composeAround(input: Prefs, cpu: string, gpu: string, choice: StoreChoice = {}): Build | undefined {
  const prefs = normalise(input)
  const pool = pools(prefs)
  const only = { ...pool, cpus: pool.cpus.filter((x) => x.p.id === cpu), gpus: pool.gpus.filter((x) => x.p.id === gpu) }
  if (!only.cpus.length || !only.gpus.length) return undefined
  const best = search(prefs, only, prefs.budget).best
  return best && toBuild(spendLeftover(best.parts, prefs, only, prefs.budget), prefs, choice)
}

export function compose(input: Prefs, choice: StoreChoice = {}): Build {
  const prefs = normalise(input)
  const pool = pools(prefs)
  // Esthétique : on garde de quoi payer les finitions (rallonges gainées, ventilateurs) quand le budget le permet. Zéro sinon.
  let room = prefs.budget - finishReserve(prefs)
  let found = search(prefs, pool, room)
  if (!found.best && room < prefs.budget) found = search(prefs, pool, (room = prefs.budget))
  // Trop cher ou introuvable : on relâche les goûts, puis les marques, jamais les magasins.
  const looser: Partial<Prefs>[] = [
    { color: 'indifferent', rgb: 'indifferent', quiet: false, compact: false, minStorage: 500, minRam: 16 },
    { color: 'indifferent', rgb: 'indifferent', quiet: false, compact: false, minStorage: 500, minRam: 16, cpuBrand: 'indifferent', gpuBrand: 'indifferent', wifi: false, cooling: 'indifferent', brands: {}, avoidBrands: [], gpuChip: '' },
  ]
  for (const patch of looser) {
    if (found.best) break
    const relaxed: Prefs = { ...prefs, ...patch }
    const next = search(relaxed, pools(relaxed), prefs.budget)
    found = { best: next.best, cheapest: patch.cpuBrand ? (found.cheapest ?? next.cheapest) : (next.cheapest ?? found.cheapest) }
  }
  if (found.best) {
    // Couleur demandée : la carte graphique la suit tant qu'elle garde au moins les trois quarts de la puissance de la carte libre.
    const wanted = colorOf(prefs)
    if (wanted !== 'indifferent') {
      const same = { ...pool, gpus: pool.gpus.filter((x) => x.p.look === wanted || x.p.look === 'neutre') }
      const next = same.gpus.length ? search(prefs, same, room).best : undefined
      if (next && next.parts.gpu.game >= found.best.parts.gpu.game * 0.75) return toBuild(spendLeftover(next.parts, prefs, same, room), prefs, choice)
    }
    return toBuild(spendLeftover(found.best.parts, prefs, pool, room), prefs, choice)
  }
  const parts = found.cheapest?.parts ?? aroundConflict(prefs, choice) ?? withOwned(lastResort(prefs), prefs, choice)
  return toBuild(parts, prefs, choice)
}

/** Aucune combinaison dans les magasins cochés : on montre la moins chère possible, tous magasins. */
function lastResort(prefs: Prefs): BuildParts {
  const open: Prefs = { ...DEFAULT_PREFS, usage: prefs.usage, budget: 20000, minStorage: 500 }
  return search(open, pools(open), 20000).cheapest!.parts
}

// --- Personnaliser.

const REPAIR_ORDER: Kind[] = ['psu', 'cooler', 'ram', 'board', 'case', 'cpu', 'gpu', 'ssd']

/** Répare une config autour des pièces imposées, en changeant le moins de choses possible, par ce qui y ressemble le plus. */
function repair(parts: BuildParts, fixed: Set<Kind>, prefs: Prefs, choice: StoreChoice): BuildParts | undefined {
  if (sound(parts, prefs, choice)) return parts
  const price = (p: Part) => bestOffer(p, prefs.stores, choice[p.id])?.price ?? 0
  const memo = new Map<Kind, { p: Part; cost: number }[]>()
  const options = (kind: Kind) => {
    const known = memo.get(kind)
    if (known) return known
    const now = parts[kind]
    let all = priced(kind, prefs).map((x) => x.p as Part)
    if (kind === 'ram' && now.kind === 'ram') all = ifAny(all, (p) => p.kind === 'ram' && p.gb >= now.gb)
    if (kind === 'board' && now.kind === 'board' && now.wifi) all = ifAny(all, (p) => p.kind === 'board' && p.wifi)
    // Un PC de jeu ne perd jamais sa carte graphique pour que ça rentre.
    if (kind === 'gpu' && now.kind === 'gpu' && now.vendor !== 'integre') all = ifAny(all, (p) => p.kind === 'gpu' && p.vendor !== 'integre')
    const list = all.map((p) => ({ p, cost: Math.abs(price(p) - price(now)) + (200 - taste(p, prefs)) * 0.5 })).sort((a, b) => a.cost - b.cost)
    memo.set(kind, list)
    return list
  }
  const free = REPAIR_ORDER.filter((k) => !fixed.has(k) && !ownedParts(prefs)[k])
  const involved = new Set<Kind>([...issues(parts).flatMap(deps), 'cooler'])
  for (let size = 1; size <= 4; size++) {
    let best: { parts: BuildParts; cost: number } | undefined
    for (const combo of subsets(free, size)) {
      if (!combo.some((k) => involved.has(k))) continue
      const walk = (index: number, acc: BuildParts, cost: number) => {
        // Un conflit entre pièces déjà arrêtées ne se réparera plus : inutile d'essayer la suite.
        const open = combo.slice(index)
        if (issues(acc).some((i) => !stuck(i, prefs) && !deps(i).some((k) => open.includes(k)))) return
        if (index === combo.length) {
          if (sound(acc, prefs, choice)) best = { parts: acc, cost }
          return
        }
        const kind = combo[index]!
        for (const o of options(kind)) {
          if (best && cost + o.cost >= best.cost) break
          walk(index + 1, { ...acc, [kind]: o.p } as BuildParts, cost + o.cost)
        }
      }
      walk(0, parts, 0)
    }
    if (best) return best.parts
  }
  return undefined
}

function subsets(list: Kind[], size: number): Kind[][] {
  if (size === 0) return [[]]
  return list.flatMap((head, i) => subsets(list.slice(i + 1), size - 1).map((tail) => [head, ...tail]))
}

export function swap(build: Build, input: Prefs, id: string, choice: StoreChoice = {}, keep: Kind[] = []): Build {
  const prefs = normalise(input)
  const chosen = findPart(id)
  if (!chosen || !bestOffer(chosen, prefs.stores) || ownedParts(prefs)[chosen.kind]) return build
  const draft = { ...build.parts, [chosen.kind]: chosen } as BuildParts
  const parts = repair(draft, new Set([chosen.kind, ...keep]), prefs, choice) ?? repair(draft, new Set([chosen.kind]), prefs, choice)
  return parts ? toBuild(parts, prefs, choice) : build
}

export interface Alternative {
  part: Part
  build: Build
  delta: number
  alsoChanges: Kind[]
}

export function alternatives(build: Build, input: Prefs, kind: Kind, choice: StoreChoice = {}): Alternative[] {
  const prefs = normalise(input)
  return partsOf(kind)
    .filter((p) => p.id !== build.parts[kind].id && bestOffer(p, prefs.stores))
    .flatMap((p) => {
      const next = swap(build, prefs, p.id, choice)
      if (next.parts[kind].id !== p.id) return []
      const alsoChanges = KINDS.filter((k) => k !== kind && next.parts[k].id !== build.parts[k].id)
      return [{ part: p as Part, build: next, delta: Math.round((next.total - build.total) * 100) / 100, alsoChanges }]
    })
    .sort((a, b) => a.delta - b.delta)
}

export type Custom = Partial<Record<Kind, string>>

/** Ce qu'il faut retenir pour retrouver exactement la config montrée au clic. Le dernier choix est rangé en dernier. */
export function pin(build: Build, input: Prefs, id: string, choice: StoreChoice = {}): Custom {
  const kind = findPart(id)?.kind
  const next = swap(build, input, id, choice)
  const base = compose(input, choice)
  const out: Custom = {}
  for (const k of KINDS) if (k !== kind && next.parts[k].id !== base.parts[k].id) out[k] = next.parts[k].id
  if (kind && next.parts[kind].id === id) out[kind] = id
  return out
}

/** Applique les choix manuels par-dessus la composition automatique. En cas de conflit, le plus récent gagne. */
export function customise(input: Prefs, custom: Custom, choice: StoreChoice = {}): Build {
  const build = pinned(input, custom, choice)
  // Seuls le processeur et la carte sont imposés, et le total dépasse ou l'un d'eux n'a pas pu être posé : le reste se recompose autour d'eux.
  if (custom.cpu && custom.gpu && Object.keys(custom).length === 2 && (build.missing > 0 || build.parts.cpu.id !== custom.cpu || build.parts.gpu.id !== custom.gpu)) return composeAround(input, custom.cpu, custom.gpu, choice) ?? build
  return build
}

function pinned(input: Prefs, custom: Custom, choice: StoreChoice): Build {
  const prefs = normalise(input)
  let build = compose(input, choice)
  const pins = (Object.entries(custom) as [Kind, string][]).flatMap(([kind, id]) => {
    const p = findPart(id)
    return p?.kind === kind && bestOffer(p, prefs.stores) && !ownedParts(prefs)[kind] ? [p] : []
  })
  const direct = { ...build.parts } as BuildParts
  for (const p of pins) Object.assign(direct, { [p.kind]: p })
  if (sound(direct, prefs, choice)) return toBuild(direct, prefs, choice)
  const done: Kind[] = []
  for (const p of pins) {
    build = swap(build, input, p.id, choice, done)
    done.push(p.kind)
  }
  // Le magasin choisi pour le processeur peut lui retirer son refroidisseur.
  const parts = repair(build.parts, new Set(KINDS.filter((k) => k !== 'cooler' && k !== 'case')), prefs, choice)
  return parts && parts !== build.parts ? toBuild(parts, prefs, choice) : build
}

/** Réglages demandés que la config ne respecte pas, en clair. */
export function unmet(parts: BuildParts, prefs: Prefs): string[] {
  const brand = { amd: 'AMD', intel: 'Intel', nvidia: 'Nvidia' } as const
  // Une pièce déjà à toi ne se rachète pas : ce qu'elle ne respecte pas n'est pas un manque du budget.
  const mine = ownedParts(prefs)
  const free = (k: Kind) => !mine[k]
  const out: string[] = []
  if (free('cpu') && prefs.cpuBrand !== 'indifferent' && parts.cpu.vendor !== prefs.cpuBrand) out.push(t('unmet.cpu', { brand: brand[prefs.cpuBrand] }))
  if (free('gpu') && prefs.gpuBrand !== 'indifferent' && prefs.usage !== 'bureau' && parts.gpu.vendor !== prefs.gpuBrand) out.push(t('unmet.gpu', { brand: brand[prefs.gpuBrand] }))
  if (free('board') && prefs.wifi && !parts.board.wifi) out.push(t('unmet.wifi'))
  if (free('case') && prefs.compact && parts.case.fits.length > 1) out.push(t('unmet.compact'))
  if (free('ram') && parts.ram.gb < prefs.minRam) out.push(t('unmet.ram', { n: prefs.minRam }))
  if (free('ssd') && parts.ssd.gb < prefs.minStorage) out.push(t('unmet.storage', { n: prefs.minStorage === 2000 ? 2 : 1 }))
  if (free('gpu') && prefs.gpuChip && prefs.usage !== 'bureau' && parts.gpu.chip !== prefs.gpuChip) out.push(prefs.gpuChip)
  if (free('cooler') && prefs.cooling === 'liquide' && parts.cooler.type !== 'aio') out.push(t('unmet.liquid'))
  for (const k of KINDS.filter(free)) {
    const named = prefs.brands?.[k] ?? []
    if (named.length && !named.includes(parts[k].brand)) out.push(t('unmet.brand', { part: LESSONS[k].title.toLowerCase(), brands: named.join(t('common.or')) }))
    if (prefs.avoidBrands?.includes(parts[k].brand)) out.push(t('unmet.notBrand', { part: LESSONS[k].title.toLowerCase(), brand: parts[k].brand }))
  }
  const anywhere = prefs.brands?.all ?? []
  if (anywhere.length && !KINDS.some((k) => anywhere.includes(parts[k].brand))) out.push(t('unmet.anyPart', { brands: anywhere.join(t('common.or')) }))
  return out
}
