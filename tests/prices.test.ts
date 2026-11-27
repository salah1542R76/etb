import { describe, expect, test } from 'vitest'
import { createApi, NO_PRICE_SOURCE } from '../server/api'
import { priceProvidersFrom } from '../server/assemble'
import { keepRealOffers } from '../server/finder'
import { createGuard } from '../server/guard'
import { amazonPrices } from '../server/prices/amazon'
import { claudePrices } from '../server/prices/claude'
import { checkPrices, type PriceItem, type PriceProvider, type RawOffer } from '../server/prices/registry'
import { trustCheck, type TodayCheck } from '../src/state/remote'

const item: PriceItem = { id: 'gpu-5070-pny', name: 'PNY RTX 5070', query: 'RTX 5070', price: 600, stores: ['amazon', 'aliexpress'] }
const offer = (over: Partial<RawOffer> = {}): RawOffer => ({ store: 'amazon', title: 'RTX 5070', price: 599, url: 'https://www.amazon.fr/dp/A', availability: 'en_stock', ...over })
const source = (id: string, lookup: PriceProvider['lookup'], timeoutMs?: number): PriceProvider => ({ id, label: `Source ${id}`, lookup, ...(timeoutMs ? { timeoutMs } : {}) })
const fixed = () => new Date('2026-11-27T10:00:00Z')

describe('checkPrices', () => {
  test('réunit les sources, trie par prix et date chaque offre', async () => {
    const a = source('a', async () => [offer({ price: 650, url: 'https://www.amazon.fr/dp/CHER' })])
    const b = source('b', async () => [offer({ store: 'aliexpress', price: 540, url: 'https://fr.aliexpress.com/item/1.html' })])
    const check = await checkPrices([a, b], item, fixed)
    expect(check.offers.map((o) => o.price)).toEqual([540, 650])
    expect(check.offers.map((o) => o.source)).toEqual(['b', 'a'])
    expect(check.offers.every((o) => o.checkedAt === '2026-11-27T10:00:00.000Z')).toBe(true)
    expect(check.best).toBe('https://fr.aliexpress.com/item/1.html')
    expect(check.sources).toEqual([
      { id: 'a', label: 'Source a', status: 'ok', offers: 1 },
      { id: 'b', label: 'Source b', status: 'ok', offers: 1 },
    ])
  })

  test('le meilleur prix ignore les ruptures et les prix absents', async () => {
    const a = source('a', async () => [
      offer({ price: 400, availability: 'rupture', url: 'https://www.amazon.fr/dp/R' }),
      offer({ price: null, url: 'https://www.amazon.fr/dp/N' }),
      offer({ price: 610, availability: undefined, url: 'https://www.amazon.fr/dp/OK' }),
    ])
    const check = await checkPrices([a], item, fixed)
    expect(check.best).toBe('https://www.amazon.fr/dp/OK')
    expect(check.offers.at(-1)!.price).toBeNull()
    expect(check.offers.find((o) => o.url.endsWith('/OK'))!.availability).toBe('inconnue')
  })

  test('aucun prix connu : pas de meilleur prix inventé', async () => {
    const check = await checkPrices([source('a', async () => [offer({ price: null })])], item, fixed)
    expect(check.best).toBeNull()
    expect(check.offers[0]!.price).toBeNull()
  })

  test('jette les liens hors magasin, les magasins décochés, les doublons et les prix absurdes', async () => {
    const a = source('a', async () => [
      offer({ url: 'https://www.amaz0n.fr/dp/X' }),
      offer({ url: 'http://www.amazon.fr/dp/X' }),
      offer({ store: 'leboncoin', url: 'https://www.leboncoin.fr/ad/1' }),
      offer({ store: 'aliexpress', url: 'https://www.amazon.fr/dp/X' }),
      offer({ url: 'https://www.amazon.fr/dp/A', price: -3 }),
      offer({ url: 'https://www.amazon.fr/dp/A' }),
      { store: 'amazon', title: '', price: 1, url: 'https://www.amazon.fr/dp/B' } as RawOffer,
    ])
    const b = source('b', async () => [offer({ url: 'https://www.amazon.fr/dp/A', price: 1 })])
    const check = await checkPrices([a, b], item, fixed)
    expect(check.offers).toHaveLength(1)
    expect(check.offers[0]).toMatchObject({ url: 'https://www.amazon.fr/dp/A', price: null, source: 'a' })
    expect(check.sources[1]!.offers).toBe(0)
  })

  test('une source en panne ou trop lente n’empêche pas les autres', async () => {
    const broken = source('panne', async () => {
      throw new Error('500')
    })
    const sync = source('sync', () => {
      throw new Error('tout de suite')
    })
    const slow = source('lente', () => new Promise(() => undefined), 20)
    const good = source('ok', async () => [offer()])
    const check = await checkPrices([broken, sync, slow, good], item, fixed)
    expect(check.sources.map((s) => s.status)).toEqual(['panne', 'panne', 'delai', 'ok'])
    expect(check.offers).toHaveLength(1)
  })

  test('une réponse inattendue d’une source donne une liste vide', async () => {
    const check = await checkPrices([source('a', async () => 'texte' as never)], item, fixed)
    expect(check.offers).toEqual([])
    expect(check.sources[0]!.status).toBe('ok')
  })
})

describe('route /api/prices', () => {
  const post = (body: unknown) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const guard = (perIp = 50) => createGuard({ perIp, windowMs: 60_000, daily: 500 })
  const ask = { id: 'gpu-5070-pny', stores: ['amazon'] }

  test('sans source, le dit clairement et le statut n’annonce rien', async () => {
    const api = createApi({ client: undefined, guard: guard() })
    const res = await api.request('/api/prices', post(ask))
    expect(res.status).toBe(503)
    expect((await res.json()).error).toBe(NO_PRICE_SOURCE)
    expect((await (await api.request('/api/status')).json()).prices).toBeUndefined()
  })

  test('avec une source : statut, résultat et cache', async () => {
    let calls = 0
    const api = createApi({ client: undefined, guard: guard(), prices: [source('a', async () => (calls++, [offer()]))] })
    expect((await (await api.request('/api/status')).json()).prices).toEqual(['Source a'])
    const first = await (await api.request('/api/prices', post(ask))).json()
    expect(first.best).toBe('https://www.amazon.fr/dp/A')
    expect(first.offers[0]).toMatchObject({ store: 'amazon', price: 599, availability: 'en_stock', source: 'a' })
    await api.request('/api/prices', post({ id: 'gpu-5070-pny', stores: ['amazon'] }))
    expect(calls).toBe(1)
  })

  test('une réponse partielle ou vide n’est pas gardée', async () => {
    let calls = 0
    const api = createApi({
      client: undefined,
      guard: guard(),
      prices: [source('a', async () => (calls++, [offer()])), source('b', async () => Promise.reject(new Error('x')))],
    })
    for (let i = 0; i < 2; i++) await api.request('/api/prices', post(ask))
    expect(calls).toBe(2)
  })

  test('refuse un article inconnu, et compte dans la limite d’appels', async () => {
    const api = createApi({ client: undefined, guard: guard(1), prices: [source('a', async () => [])] })
    expect((await api.request('/api/prices', post({ id: 'pirate', stores: ['amazon'] }))).status).toBe(400)
    expect((await api.request('/api/prices', post({ id: 'gpu-5070-pny', stores: ['cdiscount'] }))).status).toBe(400)
    expect((await api.request('/api/prices', post(ask))).status).toBe(200)
    expect((await api.request('/api/prices', post(ask))).status).toBe(429)
  })

  test('avec Claude branché, sa recherche web sert de source par défaut', async () => {
    const api = createApi({
      client: {} as never,
      guard: guard(),
      find: async () => [{ store: 'amazon', title: 'RTX', price: 590, url: 'https://www.amazon.fr/dp/C', note: '', availability: 'rupture' }],
    })
    expect((await (await api.request('/api/status')).json()).prices).toEqual(['Recherche web (Claude)'])
    const check = await (await api.request('/api/prices', post(ask))).json()
    expect(check.offers[0]).toMatchObject({ source: 'claude', availability: 'rupture' })
    expect(check.best).toBeNull()
  })
})

describe('branchement des sources', () => {
  test('rien sans clé', () => {
    expect(priceProvidersFrom({}, undefined, () => undefined)).toEqual([])
  })

  test('Claude seulement avec son client', () => {
    expect(priceProvidersFrom({}, {} as never, () => undefined).map((p) => p.id)).toEqual(['claude'])
  })

  test('Amazon reste débranché tant que son connecteur n’est pas écrit, et le dit', () => {
    const said: string[] = []
    expect(amazonPrices({ AMAZON_CREATORS_CLIENT_ID: 'x' }, (m) => said.push(m))).toBeUndefined()
    expect(said[0]).toMatch(/pas encore écrit/)
    expect(amazonPrices({}, (m) => said.push(m))).toBeUndefined()
    expect(said).toHaveLength(1)
  })

  test('l’adaptateur Claude transmet l’article et les magasins', async () => {
    let seen: unknown
    const p = claudePrices({} as never, async (_c, a) => ((seen = a), []))
    await p.lookup(item)
    expect(seen).toEqual({ name: 'PNY RTX 5070', query: 'RTX 5070', price: 600, stores: ['amazon', 'aliexpress'] })
  })
})

test('le finder ne garde une disponibilité que si elle est connue', () => {
  const seen = new Set(['https://www.amazon.fr/dp/A'])
  const raw = (availability: unknown) => [{ store: 'amazon', title: 'x', price: 1, url: 'https://www.amazon.fr/dp/A', note: '', availability }]
  expect(keepRealOffers(raw('rupture'), { stores: ['amazon'], seen })[0]!.availability).toBe('rupture')
  expect(keepRealOffers(raw('bientôt'), { stores: ['amazon'], seen })[0]!.availability).toBe('inconnue')
})

test('le navigateur refiltre les liens et le meilleur prix', () => {
  const result: TodayCheck = {
    checkedAt: '2026-11-27T10:00:00.000Z',
    best: 'https://evil.example/dp/A',
    sources: [],
    offers: [
      { store: 'amazon', title: 'x', price: 1, url: 'https://evil.example/dp/A', availability: 'inconnue', source: 'a', checkedAt: '' },
      { store: 'amazon', title: 'y', price: 2, url: 'https://www.amazon.fr/dp/B', availability: 'inconnue', source: 'a', checkedAt: '' },
    ],
  }
  const trusted = trustCheck(result)
  expect(trusted.offers.map((o) => o.url)).toEqual(['https://www.amazon.fr/dp/B'])
  expect(trusted.best).toBeNull()
})
