import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createWallet } from '../src/state/wallet'

/** Un serveur de poche, comme dans wallet.test.ts : chaque test dit ce que répond chaque adresse. */
function server(routes: Record<string, (req: { body: unknown; headers: Headers }) => { status?: number; body: unknown }>) {
  const seen: { path: string; body: unknown; headers: Headers }[] = []
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
    seen.push({ path, body, headers })
    const route = routes[`${init.method ?? 'GET'} ${path}`]
    if (!route) return new Response('{}', { status: 404 })
    const reply = route({ body, headers })
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } })
  })
  return seen
}

const storage = new Map<string, string>()
const win = { location: { search: '' }, dispatchEvent: vi.fn() }
const SESSION = 'S'.repeat(43)

beforeEach(() => {
  storage.clear()
  win.location.search = ''
  vi.stubGlobal('window', win)
  vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
})
afterEach(() => vi.unstubAllGlobals())

describe('parrainage dans le navigateur', () => {
  test('le code du lien d’invitation est gardé, envoyé à la première connexion, puis oublié', async () => {
    win.location.search = '?b=1200&parrain=ABCD2345'
    const seen = server({ 'POST /api/auth/verify': () => ({ body: { token: SESSION, email: 'f@ex.fr', parrain: 'ok' } }) })
    const wallet = createWallet()
    expect(wallet.getState().invite).toBe('abcd2345')
    expect(await wallet.getState().verifyCode('f@ex.fr', '123456')).toBe(true)
    const sent = seen[0]!.body as { parrain: string; appareil: string }
    expect(sent.parrain).toBe('abcd2345')
    expect(sent.appareil).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(wallet.getState().invite).toBeUndefined()
    expect(storage.has('etabli.parrain')).toBe(false)
    expect(wallet.getState().note).toContain('200 crédits de plus')
    // L'identifiant d'appareil survit à la connexion : c'est lui qui empêche de se parrainer soi-même.
    expect(storage.get('etabli.appareil')).toBe(sent.appareil)
  })

  test('un code mal formé dans l’adresse est ignoré', () => {
    win.location.search = '?parrain=<script>'
    expect(createWallet().getState().invite).toBeUndefined()
  })

  test('le refus du serveur est dit en clair', async () => {
    storage.set('etabli.parrain', 'abcd2345')
    server({ 'POST /api/auth/verify': () => ({ body: { token: SESSION, email: 'p@ex.fr', parrain: 'soi' } }) })
    const wallet = createWallet()
    await wallet.getState().verifyCode('p@ex.fr', '123456')
    expect(wallet.getState().note).toContain('ne compte pas')
  })

  test('le lien et l’historique viennent du serveur, avec l’appareil en en-tête', async () => {
    storage.set('etabli.portefeuille', SESSION)
    const seen = server({
      'GET /api/wallet': () => ({ body: { payments: 'live', credits: 500, unlocks: [], login: true, email: 'p@ex.fr' } }),
      'GET /api/parrainage': () => ({ body: { code: 'abcd2345', link: 'https://etbpc.fr/?parrain=abcd2345', invited: 2, rewards: [{ at: 1, state: 'earned', credits: 500 }, { at: 2, state: 'bidon', credits: 9 }], referrer: 500, referee: 200 } }),
    })
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().loadReferral()
    expect(wallet.getState().referral).toEqual({ link: 'https://etbpc.fr/?parrain=abcd2345', invited: 2, rewards: [{ at: 1, state: 'earned', credits: 500 }], mine: undefined, referrer: 500, referee: 200 })
    expect(seen.at(-1)!.headers.get('x-appareil')).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(seen.at(-1)!.headers.get('x-wallet')).toBe(SESSION)
  })
})
