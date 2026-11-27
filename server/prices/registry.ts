import { isStore, STORES, type Store } from '../../src/core/model'
import { isStoreUrl } from '../../src/core/stores'

/** Ce qu'on sait du stock. « inconnue » quand la source ne le dit pas : on n'en déduit rien. */
export type Availability = 'en_stock' | 'rupture' | 'inconnue'

/** L'article à vérifier, tel que le catalogue le décrit. */
export interface PriceItem {
  id: string
  name: string
  query: string
  /** Prix du catalogue, seulement comme repère pour la source. */
  price: number
  stores: readonly Store[]
}

/** Une offre telle qu'une source la rend, avant tout contrôle. */
export interface RawOffer {
  store: Store
  title: string
  price: number | null
  url: string
  availability?: Availability
}

export interface PriceOffer extends Required<RawOffer> {
  /** Identifiant de la source qui a rendu l'offre. */
  source: string
  /** Date ISO de la vérification. */
  checkedAt: string
}

/**
 * Une source de prix : la recherche web de Claude, une API officielle de marchand… Chacune n'est branchée que si ses
 * clés sont données (voir `priceProvidersFrom` dans assemble.ts).
 */
export interface PriceProvider {
  id: string
  /** Nom montré au visiteur. */
  label: string
  /** Temps laissé à la source avant de la déclarer muette. */
  timeoutMs?: number
  lookup(item: PriceItem): Promise<RawOffer[]>
}

export interface SourceReport {
  id: string
  label: string
  status: 'ok' | 'panne' | 'delai'
  offers: number
}

export interface PriceCheck {
  checkedAt: string
  /** Moins chères d'abord, celles sans prix à la fin. */
  offers: PriceOffer[]
  /** Adresse de l'offre la moins chère qui n'est pas en rupture, ou null. */
  best: string | null
  sources: SourceReport[]
}

const DEFAULT_TIMEOUT = 30_000
const MAX_PER_SOURCE = 8
const AVAILABILITY: readonly Availability[] = ['en_stock', 'rupture', 'inconnue']

const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '')

class Timeout extends Error {}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Timeout()), ms)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}

/** Une source peut se tromper ou être piégée : seules passent les pages https d'un magasin coché, avec un prix plausible. */
export function keepValid(raw: unknown, item: PriceItem): RawOffer[] {
  if (!Array.isArray(raw)) return []
  const out: RawOffer[] = []
  for (const entry of raw as unknown[]) {
    if (!entry || typeof entry !== 'object') continue
    const { store, title, price, url, availability } = entry as Record<string, unknown>
    if (typeof store !== 'string' || !isStore(store) || !item.stores.includes(store)) continue
    if (typeof url !== 'string' || !isStoreUrl(store, url) || out.some((o) => o.url === url)) continue
    const name = clean(title, 140)
    if (!name) continue
    const amount = typeof price === 'number' && Number.isFinite(price) && price > 0 && price < 20000 ? Math.round(price * 100) / 100 : null
    const stock = AVAILABILITY.includes(availability as Availability) ? (availability as Availability) : 'inconnue'
    out.push({ store, title: name, price: amount, url, availability: stock })
    if (out.length === MAX_PER_SOURCE) break
  }
  return out
}

/** Interroge toutes les sources en même temps. Une source en panne ou trop lente n'empêche pas les autres de répondre. */
export async function checkPrices(providers: readonly PriceProvider[], item: PriceItem, now: () => Date = () => new Date()): Promise<PriceCheck> {
  const stores = STORES.filter((s) => item.stores.includes(s))
  const asked = { ...item, stores }
  const results = await Promise.allSettled(providers.map((p) => withTimeout(Promise.resolve().then(() => p.lookup(asked)), p.timeoutMs ?? DEFAULT_TIMEOUT)))
  const checkedAt = now().toISOString()
  const offers: PriceOffer[] = []
  const sources = results.map((result, i): SourceReport => {
    const { id, label } = providers[i]!
    if (result.status === 'rejected') {
      const late = result.reason instanceof Timeout
      if (!late) console.error(`[prix:${id}]`, result.reason instanceof Error ? `${result.reason.name}: ${result.reason.message}` : result.reason)
      return { id, label, status: late ? 'delai' : 'panne', offers: 0 }
    }
    const kept = keepValid(result.value, asked).filter((o) => !offers.some((seen) => seen.url === o.url))
    for (const o of kept) offers.push({ ...o, availability: o.availability ?? 'inconnue', source: id, checkedAt })
    return { id, label, status: 'ok', offers: kept.length }
  })
  offers.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
  const best = offers.find((o) => o.price !== null && o.availability !== 'rupture')?.url ?? null
  return { checkedAt, offers, best, sources }
}
