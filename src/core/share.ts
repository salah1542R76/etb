import { findGear } from './gear'
import { DEFAULT_PREFS, STORES, isCategory, isKind, isStore, type Category, type Kind, type Prefs, type Store } from './model'
import { findPart } from './parts'
import { isOwnedKey, validOwned } from './owned'

export const STEPS = ['besoin', 'pc', 'setup', '3d', 'achat'] as const
export type Step = (typeof STEPS)[number]

export interface SharedState {
  step: Step
  prefs: Prefs
  custom: Partial<Record<Kind, string>>
  categories: Category[]
  gearCustom: Partial<Record<Category, string>>
  caps: Partial<Record<Category, number>>
  /** Magasin choisi pour un article donné. */
  choice: Record<string, Store>
}

// Bras d'écran et micro sur bras : le setup complet qu'on voit en vrai, retirables d'un geste.
export const DEFAULT_CATEGORIES: Category[] = ['ecran', 'bras', 'clavier', 'souris', 'tapis', 'casque', 'micro', 'bureau', 'chaise']

export const DEFAULT_STATE: SharedState = {
  step: 'besoin',
  prefs: DEFAULT_PREFS,
  custom: {},
  categories: DEFAULT_CATEGORIES,
  gearCustom: {},
  caps: {},
  choice: {},
}

/** Champs à choix fermé : clé d'adresse, champ, valeurs permises. */
const CHOICES = [
  ['u', 'usage', ['jeux', 'esport', 'stream', 'creation', 'rendu3d', 'bureau', 'ia']],
  ['r', 'resolution', ['1080p', '1440p', '4k']],
  ['gpu', 'gpuBrand', ['indifferent', 'nvidia', 'amd', 'intel']],
  ['cpu', 'cpuBrand', ['indifferent', 'amd', 'intel']],
  ['c', 'color', ['indifferent', 'noir', 'blanc']],
  ['rgb', 'rgb', ['indifferent', 'oui', 'non']],
  ['ram', 'minRam', [16, 32, 64]],
  ['ssd', 'minStorage', [500, 1000, 2000]],
  ['q', 'quiet', [false, true]],
  ['k', 'compact', [false, true]],
  ['w', 'wifi', [false, true]],
  ['wc', 'cooling', ['indifferent', 'liquide', 'air']],
] as const

const pairs = (map: Record<string, string | number>) =>
  Object.entries(map)
    .map(([k, v]) => `${k}:${v}`)
    .join(',')

const STORE_CODE: Record<Store, string> = { amazon: 'a', leboncoin: 'l', aliexpress: 'x' }

export function encodeState(state: SharedState): string {
  const q = new URLSearchParams()
  const { prefs } = state
  if (state.step !== DEFAULT_STATE.step) q.set('v', state.step)
  if (prefs.budget !== DEFAULT_PREFS.budget) q.set('b', String(prefs.budget))
  if (prefs.gearBudget !== DEFAULT_PREFS.gearBudget) q.set('gb', String(prefs.gearBudget))
  for (const [key, field] of CHOICES) if (prefs[field] !== DEFAULT_PREFS[field]) q.set(key, String(prefs[field]))
  if (prefs.stores.length !== STORES.length) q.set('s', prefs.stores.map((s) => STORE_CODE[s]).join(''))
  if (Object.keys(state.custom).length) q.set('p', pairs(state.custom as Record<string, string>))
  if (state.categories.join() !== DEFAULT_CATEGORIES.join()) q.set('g', state.categories.join(','))
  if (Object.keys(state.gearCustom).length) q.set('gp', pairs(state.gearCustom as Record<string, string>))
  if (Object.keys(state.caps).length) q.set('gc', pairs(state.caps as Record<string, number>))
  if (Object.keys(prefs.owned ?? {}).length) q.set('o', pairs(prefs.owned as Record<string, string>))
  if (Object.keys(state.choice).length) q.set('st', pairs(Object.fromEntries(Object.entries(state.choice).map(([id, s]) => [id, STORE_CODE[s]]))))
  return q.toString()
}

const money = (raw: string | null, fallback: number, min: number) => {
  const n = raw === null ? NaN : Number(raw)
  return Number.isFinite(n) && n >= min ? Math.min(Math.round(n), 20000) : fallback
}

function readPairs(raw: string | null): [string, string][] {
  return (raw ?? '').split(',').flatMap((chunk) => {
    const [k, v] = chunk.split(':')
    return k && v ? [[k, v] as [string, string]] : []
  })
}

export function decodeState(query: string): SharedState {
  const q = new URLSearchParams(query)
  const prefs: Prefs = { ...DEFAULT_PREFS }
  prefs.budget = money(q.get('b'), DEFAULT_PREFS.budget, 100)
  prefs.gearBudget = money(q.get('gb'), DEFAULT_PREFS.gearBudget, 0)
  for (const [key, field, values] of CHOICES) {
    const raw = q.get(key)
    const match = values.find((v) => String(v) === raw)
    if (match !== undefined) Object.assign(prefs, { [field]: match })
  }
  const stores = STORES.filter((s) => (q.get('s') ?? 'alx').includes(STORE_CODE[s]))
  prefs.stores = stores.length ? stores : [...STORES]

  // Déjà à toi : seulement des pièces connues, modèle du catalogue ou générique.
  const owned: NonNullable<Prefs['owned']> = {}
  for (const [key, id] of readPairs(q.get('o'))) if (isOwnedKey(key) && validOwned(key, id)) owned[key] = id
  prefs.owned = owned

  const custom: SharedState['custom'] = {}
  for (const [kind, id] of readPairs(q.get('p'))) if (isKind(kind) && findPart(id)?.kind === kind) custom[kind] = id

  const gearCustom: SharedState['gearCustom'] = {}
  for (const [cat, id] of readPairs(q.get('gp'))) if (isCategory(cat) && findGear(id)?.category === cat) gearCustom[cat] = id

  const caps: SharedState['caps'] = {}
  for (const [cat, n] of readPairs(q.get('gc'))) if (isCategory(cat) && Number(n) > 0) caps[cat] = Math.min(Math.round(Number(n)), 20000)

  const choice: SharedState['choice'] = {}
  for (const [id, code] of readPairs(q.get('st'))) {
    const store = STORES.find((s) => STORE_CODE[s] === code)
    if (store && isStore(store) && (findPart(id) || findGear(id))) choice[id] = store
  }

  const asked = q.get('g')
  const listed = asked === null ? undefined : [...new Set(asked.split(',').filter(isCategory))]
  // « g= » veut dire sans setup ; une liste illisible revient aux choix par défaut.
  const categories = listed && (listed.length || asked === '') ? listed : DEFAULT_CATEGORIES
  const step = STEPS.find((s) => s === q.get('v'))
  return {
    step: step ?? DEFAULT_STATE.step,
    prefs,
    custom,
    categories,
    gearCustom,
    caps,
    choice,
  }
}
