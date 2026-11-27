import { describe, expect, test } from 'vitest'
import { cleanAdvice } from '../server/advisor'
import { createApi } from '../server/api'
import { createGuard } from '../server/guard'

const guard = () => createGuard({ perIp: 50, windowMs: 60_000, daily: 500 })
const post = (body: unknown, headers: Record<string, string> = {}) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body),
})

describe('API', () => {
  const offline = createApi({ client: undefined, guard: guard() })
  const advice = { reply: 'Voilà.', prefs: { color: 'blanc' }, parts: [], gear: [] }
  const online = (over: object = {}) =>
    createApi({
      client: {} as never,
      guard: guard(),
      advise: async () => advice as never,
      find: async () => [{ store: 'amazon', title: 'RTX', price: 900, url: 'https://www.amazon.fr/dp/A', note: '' }],
      ...over,
    })

  test('dit si Claude est branché', async () => {
    expect(await (await offline.request('/api/status')).json()).toEqual({ ai: false, payments: false })
    expect(await (await online().request('/api/status')).json()).toEqual({ ai: true, prices: ['Recherche web (Claude)'], payments: false })
  })

  test('sans clé, répond 503 en français', async () => {
    const res = await offline.request('/api/advisor', post({ message: 'blanc', history: [], state: '' }))
    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/clé/)
  })

  test('conseil : renvoie la réponse de Claude', async () => {
    const res = await online().request('/api/advisor', post({ message: 'en blanc', history: [], state: 'b=1500' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual(advice)
  })

  test.each([
    ['', 'corps vide'],
    ['{', 'JSON cassé'],
    [{}, 'sans message'],
    [{ message: '   ', history: [], state: '' }, 'message vide'],
    [{ message: 'x'.repeat(2000), history: [], state: '' }, 'message trop long'],
    [{ message: 'ok', history: Array(50).fill({ role: 'user', text: 'a' }), state: '' }, 'historique trop long'],
    [{ message: 'ok', history: [{ role: 'system', text: 'a' }], state: '' }, 'rôle interdit'],
  ])('refuse une demande invalide (%#)', async (body: unknown, _why: string) => {
    expect((await online().request('/api/advisor', post(body))).status).toBe(400)
  })

  test('annonces : seulement pour un article du catalogue', async () => {
    const ok = await online().request('/api/offers', post({ id: 'gpu-5070-pny', stores: ['amazon'] }))
    expect(ok.status).toBe(200)
    expect((await ok.json()).offers).toHaveLength(1)
    expect((await online().request('/api/offers', post({ id: 'pirate', stores: ['amazon'] }))).status).toBe(400)
    expect((await online().request('/api/offers', post({ id: 'gpu-5070-pny', stores: ['cdiscount'] }))).status).toBe(400)
    expect((await online().request('/api/offers', post({ id: 'gpu-5070-pny', stores: [] }))).status).toBe(400)
  })

  test('la même recherche n’est pas payée deux fois', async () => {
    let calls = 0
    const api = online({ find: async () => (calls++, [{ store: 'amazon', title: 'x', price: 1, url: 'https://www.amazon.fr/dp/A', note: '' }]) })
    await api.request('/api/offers', post({ id: 'gpu-5070-pny', stores: ['amazon', 'leboncoin'] }))
    await api.request('/api/offers', post({ id: 'gpu-5070-pny', stores: ['leboncoin', 'amazon'] }))
    expect(calls).toBe(1)
  })

  test('une recherche vide n’est pas retenue', async () => {
    let calls = 0
    const api = online({ find: async () => (calls++, []) })
    for (let i = 0; i < 2; i++) await api.request('/api/offers', post({ id: 'gpu-5070-pny', stores: ['amazon'] }))
    expect(calls).toBe(2)
  })

  test('une panne de Claude donne un message propre, sans détail interne', async () => {
    const api = online({
      advise: async () => {
        throw new Error('sk-ant-secret')
      },
    })
    const res = await api.request('/api/advisor', post({ message: 'ok', history: [], state: '' }))
    expect(res.status).toBe(502)
    expect(JSON.stringify(await res.json())).not.toContain('sk-ant')
  })

  test('trop d’appels : 429 avec le délai', async () => {
    const api = online({ guard: createGuard({ perIp: 1, windowMs: 60_000, daily: 10 }) })
    const call = () => api.request('/api/advisor', post({ message: 'ok', history: [], state: '' }, { 'x-forwarded-for': '1.2.3.4' }))
    await call()
    const res = await call()
    expect(res.status).toBe(429)
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0)
  })

  test('derrière Cloudflare, compte le vrai visiteur et pas le relais', async () => {
    const api = online({ guard: createGuard({ perIp: 1, windowMs: 60_000, daily: 10 }) })
    const call = (ip: string) => api.request('/api/advisor', post({ message: 'ok', history: [], state: '' }, { 'cf-connecting-ip': ip, 'x-forwarded-for': `${ip}, 10.0.0.1` }))
    expect((await call('1.1.1.1')).status).toBe(200)
    expect((await call('2.2.2.2')).status).toBe(200)
    expect((await call('1.1.1.1')).status).toBe(429)
  })

  test('une route inconnue répond 404 en JSON', async () => {
    const res = await online().request('/api/inconnu')
    expect(res.status).toBe(404)
    expect((await res.json()).error).toBeTruthy()
  })

  test('refuse un corps énorme', async () => {
    const res = await online().request('/api/advisor', post({ message: 'ok', history: [], state: 'x'.repeat(200_000) }))
    expect([400, 413]).toContain(res.status)
  })
})

describe('cleanAdvice', () => {
  test('ne garde que des réglages valides et des articles connus', () => {
    const out = cleanAdvice({
      reply: 'Ok',
      prefs: { budget: 1500, color: 'fuchsia', gpuBrand: 'nvidia', stores: ['amazon', 'cdiscount'], minRam: 48, wifi: 'oui' },
      parts: ['gpu-5070-pny', 'inconnu'],
      gear: ['souris-g305', 'souris-inventee'],
    })
    expect(out.prefs).toEqual({ budget: 1500, gpuBrand: 'nvidia', stores: ['amazon'] })
    expect(out.parts).toEqual(['gpu-5070-pny'])
    expect(out.gear).toEqual(['souris-g305'])
  })

  test('accepte mémoire et stockage écrits en texte', () => {
    expect(cleanAdvice({ reply: 'x', prefs: { minRam: '32', minStorage: '2000' }, parts: [], gear: [] }).prefs).toEqual({ minRam: 32, minStorage: 2000 })
  })

  test('un budget fou est ignoré', () => {
    expect(cleanAdvice({ reply: 'x', prefs: { budget: 1e9 }, parts: [], gear: [] }).prefs).toEqual({})
    expect(cleanAdvice({ reply: 'x', prefs: { budget: -1 }, parts: [], gear: [] }).prefs).toEqual({})
  })
})
