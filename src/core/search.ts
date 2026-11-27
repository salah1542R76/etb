import { t } from '../i18n'
import { issues, type Issue } from './compat'
import { bestOffer, swap, type StoreChoice } from './composer'
import { GEAR } from './gear'
import { GEAR_LESSONS, LESSONS } from './lessons'
import { KINDS, STORES, type Build, type Category, type Gear, type Kind, type Part, type Prefs, type Store } from './model'
import { PARTS } from './parts'

export type Found = Part | Gear

/** Mots qu'on tape pour désigner une pièce sans la nommer. */
const KIND_WORDS: Record<Kind, string> = {
  cpu: 'processeur proc proco cpu processor',
  cooler: 'refroidissement refroidisseur ventirad ventilateur radiateur watercooling watercool cooler cooling fan',
  board: 'carte mere cm motherboard mobo',
  ram: 'memoire vive ram barrette memory',
  gpu: 'carte graphique gpu cg graphics card',
  ssd: 'ssd disque stockage nvme drive storage',
  psu: 'alimentation alim psu power supply',
  case: 'boitier tour case tower',
}
const CATEGORY_WORDS: Record<Category, string> = {
  ecran: 'ecran moniteur screen monitor display',
  clavier: 'clavier keyboard',
  souris: 'souris mouse',
  tapis: 'tapis mousepad pad',
  casque: 'casque headset',
  micro: 'micro microphone',
  webcam: 'webcam camera',
  enceintes: 'enceinte haut parleur speaker speakers',
  bureau: 'bureau desk table',
  chaise: 'chaise fauteuil siege chair',
  bras: 'bras support arm',
  lampe: 'lampe lumiere eclairage lamp light',
}
/** Même mot, autre langue ou autre accord. */
const SAME: Record<string, string> = { blanche: 'blanc', white: 'blanc', noire: 'noir', black: 'noir', wireless: 'sansfil', geforce: 'nvidia', radeon: 'amd' }
const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'un', 'une', 'en', 'pour', 'avec', 'et', 'a', 'd', 'l', 'mon', 'ma', 'je', 'veux'])

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/sans fil/g, 'sansfil')
    .replace(/[^a-z0-9]+/g, ' ')

/** Pluriel retiré des deux côtés : « barrettes » trouve « barrette ». */
const word = (w: string) => {
  const one = w.length > 3 && w.endsWith('s') && !/\d/.test(w) ? w.slice(0, -1) : w
  return SAME[one] ?? one
}
export const words = (text: string): string[] => plain(text).split(' ').filter(Boolean).map(word)

function extra(item: Found): string {
  if ('category' in item) return `${CATEGORY_WORDS[item.category]} ${GEAR_LESSONS[item.category].title} ${item.facts.join(' ')} ${item.shape.wireless ? 'sansfil' : ''} ${item.look}`
  const look = item.look === 'neutre' ? '' : item.look
  switch (item.kind) {
    case 'cpu':
      return `${KIND_WORDS.cpu} ${item.socket} ${item.vendor === 'intel' ? 'core' : ''} ${item.cores} coeurs`
    case 'gpu':
      return `${KIND_WORDS.gpu} ${item.vendor} ${item.vram} go ${look}`
    case 'board':
      return `${KIND_WORDS.board} ${item.socket} ${item.ram} ${item.size} ${item.wifi ? 'wifi' : ''} ${look}`
    case 'ram':
      return `${KIND_WORDS.ram} ${item.gb}go ${look}`
    case 'ssd':
      return `${KIND_WORDS.ssd} ${item.gb >= 1000 ? `${item.gb / 1000}to` : `${item.gb}go`} gen${item.gen}`
    case 'psu':
      return `${KIND_WORDS.psu} ${item.watts} ${item.watts}w ${item.modular ? 'modulaire' : ''} ${look}`
    case 'case':
      return `${KIND_WORDS.case} ${item.fits.join(' ')} ${item.style} ${look}`
    case 'cooler':
      return `${KIND_WORDS.cooler} ${item.type} ${item.rad || ''} ${look}`
  }
}

interface Entry {
  item: Found
  core: string[]
  more: string[]
  /** Tout collé : « rtx5070 » trouve « RTX 5070 ». */
  glued: string
  /** Mots de la puce ou du modèle qu'une recherche précise devrait tous couvrir. */
  chip: string[]
  cheapest: number
}

const INDEX: Entry[] = [...PARTS, ...GEAR].map((item) => {
  const core = words(`${item.brand} ${item.name}`)
  return {
    item,
    core,
    more: words(extra(item)),
    glued: core.join(''),
    chip: words('chip' in item ? item.chip : item.name),
    cheapest: Math.min(...STORES.flatMap((s) => (item.offers[s] ? [item.offers[s].price] : []))),
  }
})

/** Deux mots à une faute de frappe près (lettre en trop, en moins, changée ou inversée). */
function oneTypo(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const rest = (x: string, y: string) => x.slice(i + 1) === y.slice(i + 1)
  if (a.length === b.length) return rest(a, b) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

const TYPO = 0.9

/** Note d'un mot tapé face à un article : 0 s'il ne colle à rien. */
function scoreWord(q: string, e: Entry): number {
  const digits = /^\d+$/.test(q)
  // « 32 » ne doit pas trouver « 3200 » : un nombre court se compare en entier.
  const prefix = (w: string) => (digits ? q.length >= 3 : q.length >= 2) && w.startsWith(q)
  if (e.core.includes(q)) return 3
  if (e.core.some(prefix)) return 2
  if (e.more.includes(q)) return 2
  if (e.more.some(prefix)) return 1.5
  if (q.length >= 3 && e.glued.includes(q)) return 1
  // Pas de faute de frappe sur un numéro de modèle : 7800X3D et 9800X3D sont deux pièces.
  if (q.length >= 4 && !/\d/.test(q) && [...e.core, ...e.more].some((w) => oneTypo(q, w))) return TYPO
  return 0
}

export interface SearchResult {
  items: Found[]
  /** Faux quand aucun article ne colle à tous les mots : on montre les plus proches. */
  exact: boolean
  /** Nombre d'articles trouvés, avant la limite. */
  count: number
}

/** Cherche dans tout le catalogue, pièces et setup. `first` fait passer devant les articles de l'étape en cours. */
export function search(query: string, first: 'pc' | 'setup' = 'pc', limit = 10): SearchResult {
  const asked = words(query).filter((w) => !STOP.has(w))
  if (!asked.length) return { items: [], exact: true, count: 0 }
  const rated = INDEX.map((e) => {
    const notes = asked.map((q) => scoreWord(q, e))
    const hits = notes.filter((n) => n > 0).length
    const missed = e.chip.filter((w) => !asked.some((q) => w === q || w.startsWith(q))).length
    const here = ('category' in e.item ? 'setup' : 'pc') === first ? 0.5 : 0
    // « Sans carte graphique » ou « refroidisseur fourni » ne passent pas devant les vraies pièces.
    const free = e.cheapest === 0 ? 2 : 0
    return { e, hits, typo: notes.includes(TYPO), score: notes.reduce((a, b) => a + b, 0) - missed * 0.1 + here - free }
  }).filter((r) => r.hits > 0)
  const full = rated.filter((r) => r.hits === asked.length)
  const sure = full.filter((r) => !r.typo)
  const pool = sure.length ? sure : full.length ? full : rated
  pool.sort((a, b) => b.hits - a.hits || b.score - a.score || a.e.cheapest - b.e.cheapest)
  return { items: pool.slice(0, limit).map((r) => r.e.item), exact: full.length > 0, count: pool.length }
}

export type Fit =
  | { state: 'ici' }
  | { state: 'ok'; build: Build }
  | { state: 'change'; build: Build; also: Kind[]; issue?: Issue }
  | { state: 'non' }

/** Ce que devient la config si on y met cette pièce, avec la même réparation que les remplacements proposés. */
export function fit(build: Build, prefs: Prefs, part: Part, choice: StoreChoice = {}): Fit {
  if (build.parts[part.kind].id === part.id) return { state: 'ici' }
  const next = swap(build, prefs, part.id, choice)
  if (next.parts[part.kind].id !== part.id) return { state: 'non' }
  const also = KINDS.filter((k) => k !== part.kind && next.parts[k].id !== build.parts[k].id)
  if (!also.length) return { state: 'ok', build: next }
  const issue = issues({ ...build.parts, [part.kind]: part })[0]
  return { state: 'change', build: next, also, issue }
}

/** Meilleur prix dans les magasins cochés, sinon le meilleur ailleurs pour le dire. */
export function priceOf(item: Found, stores: Store[], choice: StoreChoice = {}) {
  const here = bestOffer(item, stores, choice[item.id])
  return here ? { offer: here, outside: false } : { offer: bestOffer(item, [...STORES]), outside: true }
}

export const kindLabel = (item: Found): string => ('category' in item ? GEAR_LESSONS[item.category].title : LESSONS[item.kind].title)

/** La caractéristique qui distingue l'article, en quelques mots. */
export function keySpec(item: Found): string {
  if ('category' in item) return item.facts.slice(0, 3).join(', ')
  switch (item.kind) {
    case 'cpu':
      return `${t('fact.cores', { n: item.cores })}, ${item.socket}`
    case 'gpu':
      return item.vendor === 'integre' ? t('search.noGpu') : t('fact.vram', { n: item.vram })
    case 'board':
      return `${item.socket}, ${item.ram}, ${item.size}${item.wifi ? t('search.wifi') : ''}`
    case 'ram':
      return `${t('unit.gb', { n: item.gb })} ${item.type}`
    case 'ssd':
      return `${item.gb >= 1000 ? t('unit.tb', { n: item.gb / 1000 }) : t('unit.gb', { n: item.gb })}, PCIe ${item.gen}`
    case 'psu':
      return `${item.watts} W${item.modular ? t('search.modular') : ''}`
    case 'case':
      return t('search.case', { fits: item.fits.join(t('common.or')), max: item.gpuMax })
    case 'cooler':
      return item.type === 'fourni' ? t('fact.boxed') : item.type === 'aio' ? t('generic.aio', { rad: item.rad }) : t('search.air', { h: item.height })
  }
}
