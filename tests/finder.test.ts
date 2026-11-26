import { describe, expect, test } from 'vitest'
import { findOffers, keepRealOffers, seenUrls } from '../server/finder'

const SEEN = new Set(['https://www.amazon.fr/dp/B0DYPFY7JG', 'https://www.leboncoin.fr/ck/accessoires_informatique/rtx-3070'])

const offer = (over: object = {}) => ({
  store: 'amazon',
  title: 'MSI RTX 5070 Ventus 2X',
  price: 919.99,
  url: 'https://www.amazon.fr/dp/B0DYPFY7JG',
  note: 'Neuf',
  ...over,
})

describe('keepRealOffers', () => {
  const keep = (list: unknown) => keepRealOffers(list, { stores: ['amazon', 'leboncoin'], seen: SEEN })

  test('garde une offre vue dans les résultats', () => {
    expect(keep([offer()])).toHaveLength(1)
  })

  test('jette un lien jamais vu dans les résultats', () => {
    expect(keep([offer({ url: 'https://www.amazon.fr/dp/INVENTE' })])).toEqual([])
  })

  test('jette un lien d’un magasin décoché', () => {
    const seen = new Set(['https://fr.aliexpress.com/item/1.html'])
    const list = [offer({ store: 'aliexpress', url: 'https://fr.aliexpress.com/item/1.html' })]
    expect(keepRealOffers(list, { stores: ['amazon'], seen })).toEqual([])
  })

  test('jette un lien qui ne correspond pas au magasin annoncé', () => {
    expect(keep([offer({ store: 'leboncoin' })])).toEqual([])
  })

  test('jette les adresses dangereuses, même « vues »', () => {
    const seen = new Set(['javascript:alert(1)', 'http://www.amazon.fr/dp/B0'])
    const list = [offer({ url: 'javascript:alert(1)' }), offer({ url: 'http://www.amazon.fr/dp/B0' })]
    expect(keepRealOffers(list, { stores: ['amazon'], seen })).toEqual([])
  })

  test('un prix absent reste absent, un prix absurde est retiré', () => {
    expect(keep([offer({ price: null })])[0]!.price).toBeNull()
    expect(keep([offer({ price: -4 })])[0]!.price).toBeNull()
    expect(keep([offer({ price: 'gratuit' })])[0]!.price).toBeNull()
  })

  test('coupe les textes trop longs et limite à six', () => {
    const many = Array.from({ length: 12 }, () => offer({ title: 'x'.repeat(900) }))
    const kept = keep(many)
    expect(kept.length).toBeLessThanOrEqual(6)
    expect(kept[0]!.title.length).toBeLessThanOrEqual(140)
  })

  test.each([null, undefined, 'texte', 42, {}, [null], [{}]])('une réponse inattendue donne une liste vide : %s', (raw) => {
    expect(keep(raw)).toEqual([])
  })
})

test('seenUrls lit seulement les résultats de recherche', () => {
  const urls = seenUrls([
    { type: 'text', text: 'https://www.amazon.fr/dp/TEXTE' },
    { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://www.amazon.fr/dp/OK' }] },
    { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } },
  ])
  expect([...urls]).toEqual(['https://www.amazon.fr/dp/OK'])
})

describe('findOffers', () => {
  const result = (url: string) => ({ type: 'web_search_tool_result', tool_use_id: 't', content: [{ type: 'web_search_result', url, title: 'x' }] })
  const submit = (offers: unknown[]) => ({ type: 'tool_use', id: 'u', name: 'rendre_offres', input: { offers } })
  const fake = (...responses: object[]) => {
    const calls: { messages: unknown[]; tools: { allowed_domains?: string[] }[] }[] = []
    return {
      calls,
      client: {
        beta: {
          messages: {
            create: async (body: (typeof calls)[number]) => {
              calls.push(structuredClone(body))
              return responses[calls.length - 1]
            },
          },
        },
      } as never,
    }
  }
  const ask = { name: 'RTX 5070', query: 'RTX 5070 12 Go', price: 920, stores: ['amazon'] as const }

  test('ne cherche que dans les magasins cochés', async () => {
    const { client, calls } = fake({ stop_reason: 'tool_use', content: [result('https://www.amazon.fr/dp/A'), submit([offer({ url: 'https://www.amazon.fr/dp/A' })])] })
    const offers = await findOffers(client, { ...ask, stores: ['amazon'] })
    expect(offers).toHaveLength(1)
    expect(calls[0]!.tools[0]!.allowed_domains).toEqual(['amazon.fr'])
  })

  test('reprend après une pause et garde les adresses déjà vues', async () => {
    const { client, calls } = fake(
      { stop_reason: 'pause_turn', content: [result('https://www.amazon.fr/dp/A')] },
      { stop_reason: 'tool_use', content: [submit([offer({ url: 'https://www.amazon.fr/dp/A' })])] },
    )
    expect(await findOffers(client, { ...ask, stores: ['amazon'] })).toHaveLength(1)
    expect(calls).toHaveLength(2)
    expect(calls[1]!.messages).toHaveLength(2)
  })

  test('pas d’offre rendue : liste vide, sans erreur', async () => {
    const { client } = fake({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'Rien trouvé.' }] })
    expect(await findOffers(client, { ...ask, stores: ['amazon'] })).toEqual([])
  })

  test('ne tourne jamais sans fin', async () => {
    const pause = { stop_reason: 'pause_turn', content: [] }
    const { client, calls } = fake(pause, pause, pause, pause, pause, pause, pause)
    expect(await findOffers(client, { ...ask, stores: ['amazon'] })).toEqual([])
    expect(calls.length).toBeLessThanOrEqual(4)
  })
})
