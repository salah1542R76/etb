import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createWallet } from '../src/state/wallet'

interface Req {
  path: string
  method: string
  token: string | undefined
  body: unknown
}

/** Un serveur de poche : chaque test dit ce que répond chaque adresse. */
function server(routes: Record<string, (req: Req) => { status?: number; body: unknown } | 'down'>) {
  const seen: Req[] = []
  vi.stubGlobal('fetch', async (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    const req: Req = { path, method: init.method ?? 'GET', token: headers.get('x-wallet') ?? undefined, body: typeof init.body === 'string' ? JSON.parse(init.body) : undefined }
    seen.push(req)
    const route = routes[`${req.method} ${path}`]
    if (!route) return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } })
    const reply = route(req)
    if (reply === 'down') throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } })
  })
  return seen
}

const storage = new Map<string, string>()
const win = { self: {}, top: {}, location: { assign: vi.fn(), search: '' }, open: vi.fn(), dispatchEvent: vi.fn() }
win.self = win.top = win

beforeEach(() => {
  storage.clear()
  win.location.assign.mockClear()
  win.open.mockClear()
  win.dispatchEvent.mockClear()
  vi.stubGlobal('window', win)
  vi.stubGlobal('localStorage', { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) })
})
afterEach(() => vi.unstubAllGlobals())

const OK = (over: object = {}) => ({ body: { payments: 'test', exists: true, credits: 1500, unlocks: ['pc:aaaaaaaaaa'], ...over } })
const TOKEN = 'T'.repeat(43)

describe('connexion par e-mail, côté navigateur', () => {
  const SESSION = 'S'.repeat(43)

  test('un compte connecté et admin est reconnu au chargement', async () => {
    storage.set('etabli.portefeuille', SESSION)
    server({ 'GET /api/wallet': () => OK({ login: true, email: 'moi@ex.fr', admin: true }) })
    const wallet = createWallet()
    await wallet.getState().load()
    expect(wallet.getState()).toMatchObject({ login: true, email: 'moi@ex.fr', admin: true })
  })

  test('demander un code le dit, et une erreur du serveur aussi', async () => {
    server({ 'POST /api/auth/start': (req) => ((req.body as { email: string }).email === 'moi@ex.fr' ? { body: { sent: true } } : { status: 400, body: { error: 'Écris une adresse e-mail valable.' } }) })
    const wallet = createWallet()
    expect(await wallet.getState().requestCode('moi@ex.fr')).toBe(true)
    expect(wallet.getState().note).toContain('moi@ex.fr')
    expect(await wallet.getState().requestCode('nope')).toBe(false)
    expect(wallet.getState().note).toBe('Écris une adresse e-mail valable.')
  })

  test('le bon code connecte : la session remplace le jeton, et celui de l’appareil est envoyé pour verser ses crédits', async () => {
    storage.set('etabli.portefeuille', TOKEN)
    const seen = server({ 'POST /api/auth/verify': () => ({ body: { token: SESSION, email: 'moi@ex.fr', credits: 2000, unlocks: [], login: true } }) })
    const wallet = createWallet()
    expect(await wallet.getState().verifyCode('moi@ex.fr', '123456')).toBe(true)
    expect(seen[0]!.token).toBe(TOKEN)
    expect(storage.get('etabli.portefeuille')).toBe(SESSION)
    expect(wallet.getState()).toMatchObject({ email: 'moi@ex.fr', credits: 2000, code: SESSION })
  })

  test('un mauvais code ne touche à rien', async () => {
    storage.set('etabli.portefeuille', TOKEN)
    server({ 'POST /api/auth/verify': () => ({ status: 400, body: { error: 'Code incorrect.' } }) })
    const wallet = createWallet()
    expect(await wallet.getState().verifyCode('moi@ex.fr', '000000')).toBe(false)
    expect(storage.get('etabli.portefeuille')).toBe(TOKEN)
    expect(wallet.getState().note).toBe('Code incorrect.')
  })

  test('une déconnexion que le serveur n’a pas enregistrée garde la session et le dit', async () => {
    storage.set('etabli.portefeuille', SESSION)
    server({ 'GET /api/wallet': () => OK({ login: true, email: 'moi@ex.fr' }), 'POST /api/auth/logout': () => ({ status: 502, body: { error: 'La déconnexion n’a pas pu être enregistrée. Réessaie.' } }) })
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().logout()
    expect(storage.get('etabli.portefeuille')).toBe(SESSION)
    expect(wallet.getState().email).toBe('moi@ex.fr')
    expect(wallet.getState().note).toContain('pas pu')
  })

  test('se déconnecter efface le jeton de l’appareil et vide le solde affiché', async () => {
    storage.set('etabli.portefeuille', SESSION)
    const seen = server({ 'GET /api/wallet': () => OK({ login: true, email: 'moi@ex.fr' }), 'POST /api/auth/logout': () => ({ body: { ok: true } }) })
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().logout()
    expect(seen.at(-1)!.token).toBe(SESSION)
    expect(storage.has('etabli.portefeuille')).toBe(false)
    expect(wallet.getState()).toMatchObject({ email: undefined, admin: false, credits: 0, unlocks: [] })
  })
})

describe('chargement du portefeuille', () => {
  test('un site avec paiement fait payer, et montre les crédits', async () => {
    storage.set('etabli.portefeuille', TOKEN)
    const seen = server({ 'GET /api/wallet': () => OK() })
    const wallet = createWallet()
    expect(wallet.getState().ready).toBe(false)
    await wallet.getState().load()
    expect(wallet.getState()).toMatchObject({ ready: true, paywall: true, mode: 'test', credits: 1500, unlocks: ['pc:aaaaaaaaaa'] })
    expect(seen[0]!.token).toBe(TOKEN)
  })

  test('sans jeton enregistré, on n’en invente pas pour regarder', async () => {
    const seen = server({ 'GET /api/wallet': () => OK({ exists: false, credits: 0, unlocks: [] }) })
    const wallet = createWallet()
    await wallet.getState().load()
    expect(seen[0]!.token).toBeUndefined()
    expect(storage.has('etabli.portefeuille')).toBe(false)
  })

  test.each([
    ['le serveur n’a pas de paiement (404)', () => ({ status: 404, body: { error: 'Adresse inconnue.' } })],
    ['un hébergeur statique qui renvoie la page', () => ({ body: '<html>' })],
    ['une réponse sans mode', () => ({ body: { exists: false, credits: 0, unlocks: [] } })],
    ['une panne du serveur (500)', () => ({ status: 500, body: { error: 'x' } })],
  ])('%s : le site reste ouvert', async (_why, reply) => {
    server({ 'GET /api/wallet': reply })
    const wallet = createWallet()
    await wallet.getState().load()
    expect(wallet.getState()).toMatchObject({ ready: true, paywall: false })
  })

  test('un serveur injoignable laisse le site ouvert', async () => {
    server({ 'GET /api/wallet': () => 'down' })
    const wallet = createWallet()
    await wallet.getState().load()
    expect(wallet.getState()).toMatchObject({ ready: true, paywall: false })
  })

  test('une panne après un premier chargement garde le verrou et le solde', async () => {
    storage.set('etabli.portefeuille', TOKEN)
    let down = false
    server({ 'GET /api/wallet': () => (down ? 'down' : OK()) })
    const wallet = createWallet()
    await wallet.getState().load()
    down = true
    await wallet.getState().load()
    expect(wallet.getState()).toMatchObject({ paywall: true, credits: 1500, mode: 'test' })
  })

  test('une erreur du serveur au premier chargement est réessayée avant de rouvrir le site', async () => {
    let calls = 0
    server({ 'GET /api/wallet': () => (++calls === 1 ? { status: 503, body: { error: 'x' } } : OK()) })
    const wallet = createWallet(0)
    await wallet.getState().load()
    expect(calls).toBe(2)
    expect(wallet.getState()).toMatchObject({ paywall: true, credits: 1500 })
  })

  test('si le serveur bafouille deux fois de suite, le site s’ouvre plutôt que de rester coincé', async () => {
    server({ 'GET /api/wallet': () => ({ status: 503, body: { error: 'x' } }) })
    const wallet = createWallet(0)
    await wallet.getState().load()
    expect(wallet.getState()).toMatchObject({ ready: true, paywall: false })
  })

  test('une requête qui ne répond jamais est coupée au bout de quelques secondes', async () => {
    let signal: AbortSignal | undefined
    vi.stubGlobal('fetch', async (_path: string, init: RequestInit) => {
      signal = init.signal as AbortSignal
      return new Response('{}', { status: 404 })
    })
    await createWallet(0).getState().load()
    expect(signal).toBeInstanceOf(AbortSignal)
  })

  test('un jeton enregistré mais illisible est ignoré', async () => {
    storage.set('etabli.portefeuille', 'trop court')
    const seen = server({ 'GET /api/wallet': () => OK({ exists: false, credits: 0, unlocks: [] }) })
    await createWallet().getState().load()
    expect(seen[0]!.token).toBeUndefined()
  })
})

describe('débloquer', () => {
  test('un déblocage réussi met à jour les crédits et les clés', async () => {
    const seen = server({
      'GET /api/wallet': () => OK({ credits: 1000, unlocks: [] }),
      'POST /api/wallet/unlock': () => ({ body: { paid: 500, credits: 500, unlocks: ['pc:abc123def0'] } }),
    })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    expect(await wallet.getState().unlock({ pc: 'abc123def0' })).toBe(true)
    expect(wallet.getState()).toMatchObject({ credits: 500, unlocks: ['pc:abc123def0'] })
    expect(seen.at(-1)).toMatchObject({ path: '/api/wallet/unlock', token: TOKEN, body: { keys: { pc: 'abc123def0' } } })
  })

  test('pas assez de crédits : refus, le panneau des paquets s’ouvre et dit ce qui manque', async () => {
    server({
      'GET /api/wallet': () => OK({ credits: 300, unlocks: [] }),
      'POST /api/wallet/unlock': () => ({ status: 402, body: { error: 'Il te manque 200 crédits.', need: 500, credits: 300 } }),
    })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    expect(await wallet.getState().unlock({ pc: 'abc123def0' })).toBe(false)
    expect(wallet.getState().panel).toBe(true)
    expect(wallet.getState().note).toMatch(/200 crédits/)
    expect(wallet.getState().credits).toBe(300)
  })

  test('une panne pendant un déblocage ne perd rien et le dit', async () => {
    server({ 'GET /api/wallet': () => OK({ credits: 1000, unlocks: [] }), 'POST /api/wallet/unlock': () => 'down' })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    expect(await wallet.getState().unlock({ pc: 'abc123def0' })).toBe(false)
    expect(wallet.getState().credits).toBe(1000)
    expect(wallet.getState().note).toMatch(/serveur/)
    expect(wallet.getState().busy).toBe(false)
  })
})

describe('acheter des crédits', () => {
  test('crée le portefeuille (jeton) au premier achat, envoie le paquet et la config, puis part payer', async () => {
    const seen = server({ 'GET /api/wallet': () => OK({ exists: false, credits: 0, unlocks: [] }), 'POST /api/checkout': () => ({ body: { url: 'https://checkout.stripe.com/pay/x' } }) })
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().buy('c2000', 'v=pc&b=1700')
    const token = storage.get('etabli.portefeuille')!
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(seen.at(-1)).toMatchObject({ path: '/api/checkout', token, body: { pack: 'c2000', back: 'v=pc&b=1700' } })
    expect(win.location.assign).toHaveBeenCalledWith('https://checkout.stripe.com/pay/x')
    expect(wallet.getState().code).toBe(token)
  })

  test('dans un cadre (aperçu), on n’achète pas : le jeton pourrait être perdu au retour', async () => {
    const seen = server({ 'GET /api/wallet': () => OK({ exists: false, credits: 0, unlocks: [] }), 'POST /api/checkout': () => ({ body: { url: 'https://checkout.stripe.com/pay/x' } }) })
    vi.stubGlobal('window', { ...win, self: {}, top: {} })
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().buy('c1000', '')
    expect(seen.some((r) => r.path === '/api/checkout')).toBe(false)
    expect(win.open).not.toHaveBeenCalled()
    expect(win.location.assign).not.toHaveBeenCalled()
    expect(wallet.getState().note).toMatch(/propre page/)
  })

  test('une adresse de paiement qui n’est pas celle de Stripe est refusée', async () => {
    server({ 'GET /api/wallet': () => OK(), 'POST /api/checkout': () => ({ body: { url: 'https://pirate.test/pay' } }) })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().buy('c1000', '')
    expect(win.location.assign).not.toHaveBeenCalled()
    expect(wallet.getState().note).toMatch(/paiement/i)
  })

  test('une erreur du serveur est dite en clair', async () => {
    server({ 'GET /api/wallet': () => OK(), 'POST /api/checkout': () => ({ status: 502, body: { error: 'Le paiement ne répond pas pour le moment. Réessaie dans un instant.' } }) })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().buy('c1000', '')
    expect(wallet.getState().note).toBe('Le paiement ne répond pas pour le moment. Réessaie dans un instant.')
    expect(wallet.getState().busy).toBe(false)
  })

  test('deux clics d’affilée ne lancent qu’un seul achat', async () => {
    const seen = server({ 'GET /api/wallet': () => OK(), 'POST /api/checkout': () => ({ body: { url: 'https://checkout.stripe.com/pay/x' } }) })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    await Promise.all([wallet.getState().buy('c1000', ''), wallet.getState().buy('c1000', '')])
    expect(seen.filter((r) => r.path === '/api/checkout')).toHaveLength(1)
  })
})

describe('retour de la page de paiement', () => {
  test('un achat confirmé ajoute les crédits et remercie', async () => {
    server({ 'GET /api/wallet': () => OK({ credits: 0, unlocks: [] }), 'POST /api/credits/confirm': () => ({ body: { credited: 1000, pending: false, exists: true, credits: 1000, unlocks: [] } }) })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().confirm('cs_test_abc')
    expect(wallet.getState().credits).toBe(1000)
    expect(wallet.getState().note).toMatch(/1.000 crédits/)
    expect(win.dispatchEvent).toHaveBeenCalled()
  })

  test('un paiement en cours de validation le dit sans promettre', async () => {
    server({ 'GET /api/wallet': () => OK(), 'POST /api/credits/confirm': () => ({ body: { credited: 0, pending: true, exists: true, credits: 1500, unlocks: [] } }) })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().confirm('cs_test_abc')
    expect(wallet.getState().note).toMatch(/validation|confirm/i)
  })

  test('un paiement arrivé mais refusé par le serveur le dit, sans remercier', async () => {
    server({ 'GET /api/wallet': () => OK(), 'POST /api/credits/confirm': () => ({ body: { credited: 0, pending: false, rejected: true, exists: true, credits: 1500, unlocks: [] } }) })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().confirm('cs_test_abc')
    expect(wallet.getState().note).toMatch(/pas pu être crédité/)
    expect(win.dispatchEvent).not.toHaveBeenCalled()
  })

  test('un achat déjà compté ne remercie pas une deuxième fois', async () => {
    server({ 'GET /api/wallet': () => OK(), 'POST /api/credits/confirm': () => ({ body: { credited: 0, pending: false, exists: true, credits: 1500, unlocks: [] } }) })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().confirm('cs_test_abc')
    expect(win.dispatchEvent).not.toHaveBeenCalled()
  })

  test('confirm dit s’il faut réessayer : oui après une panne, non pour un achat inconnu', async () => {
    let reply: 'down' | { status?: number; body: unknown } = 'down'
    server({ 'GET /api/wallet': () => OK(), 'POST /api/credits/confirm': () => reply })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    expect(await wallet.getState().confirm('cs_test_abc')).toBe(false)
    reply = { status: 429, body: { error: 'Trop de demandes de paiement d’affilée. Réessaie dans quelques minutes.' } }
    expect(await wallet.getState().confirm('cs_test_abc')).toBe(false)
    reply = { status: 404, body: { error: 'Achat introuvable.' } }
    expect(await wallet.getState().confirm('cs_test_abc')).toBe(true)
    reply = { body: { credited: 1000, pending: false, exists: true, credits: 2500, unlocks: [] } }
    expect(await wallet.getState().confirm('cs_test_abc')).toBe(true)
  })

  test('un achat introuvable ou une panne ne cassent rien', async () => {
    server({ 'GET /api/wallet': () => OK(), 'POST /api/credits/confirm': () => ({ status: 404, body: { error: 'Achat introuvable.' } }) })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().confirm('cs_test_abc')
    expect(wallet.getState().note).toBe('Achat introuvable.')
    expect(wallet.getState().credits).toBe(1500)
  })
})

describe('code de récupération', () => {
  test('un code connu retrouve le portefeuille et remplace celui de l’appareil', async () => {
    const seen = server({ 'GET /api/wallet': (req) => (req.token === 'R'.repeat(43) ? OK({ credits: 4000, unlocks: [] }) : OK({ exists: false, credits: 0, unlocks: [] })) })
    const wallet = createWallet()
    await wallet.getState().load()
    expect(await wallet.getState().restore(`  ${'R'.repeat(43)}  `)).toBe(true)
    expect(storage.get('etabli.portefeuille')).toBe('R'.repeat(43))
    expect(wallet.getState().credits).toBe(4000)
    expect(seen.at(-1)!.token).toBe('R'.repeat(43))
  })

  test('regarder un code ne change rien tant qu’on ne confirme pas', async () => {
    storage.set('etabli.portefeuille', TOKEN)
    server({ 'GET /api/wallet': (req) => (req.token === 'R'.repeat(43) ? OK({ credits: 4000, unlocks: [] }) : OK()) })
    const wallet = createWallet()
    await wallet.getState().load()
    expect(await wallet.getState().peek('R'.repeat(43))).toBe(4000)
    expect(storage.get('etabli.portefeuille')).toBe(TOKEN)
    expect(wallet.getState().credits).toBe(1500)
  })

  test('regarder un code inconnu ou mal formé ne renvoie rien et le dit', async () => {
    storage.set('etabli.portefeuille', TOKEN)
    server({ 'GET /api/wallet': (req) => (req.token === TOKEN ? OK() : OK({ exists: false, credits: 0, unlocks: [] })) })
    const wallet = createWallet()
    await wallet.getState().load()
    expect(await wallet.getState().peek('X'.repeat(43))).toBeUndefined()
    expect(wallet.getState().note).toMatch(/aucun portefeuille/i)
    expect(await wallet.getState().peek('court')).toBeUndefined()
    expect(wallet.getState().note).toMatch(/pas valable/)
  })

  test('restaurer garde l’ancien code pour pouvoir y revenir', async () => {
    storage.set('etabli.portefeuille', TOKEN)
    server({ 'GET /api/wallet': (req) => (req.token === 'R'.repeat(43) ? OK({ credits: 4000, unlocks: [] }) : OK()) })
    const wallet = createWallet()
    await wallet.getState().load()
    expect(await wallet.getState().restore('R'.repeat(43))).toBe(true)
    expect(wallet.getState()).toMatchObject({ code: 'R'.repeat(43), previous: TOKEN })
  })

  test('un code inconnu ne change rien', async () => {
    storage.set('etabli.portefeuille', TOKEN)
    server({ 'GET /api/wallet': (req) => (req.token === TOKEN ? OK() : OK({ exists: false, credits: 0, unlocks: [] })) })
    const wallet = createWallet()
    await wallet.getState().load()
    expect(await wallet.getState().restore('X'.repeat(43))).toBe(false)
    expect(storage.get('etabli.portefeuille')).toBe(TOKEN)
    expect(wallet.getState().credits).toBe(1500)
    expect(wallet.getState().note).toMatch(/aucun portefeuille/i)
  })

  test.each(['', 'court', 'a b'.repeat(20), '<script>'.padEnd(43, 'x')])('un code mal formé (%s) est refusé sans appeler le serveur', async (code) => {
    const seen = server({ 'GET /api/wallet': () => OK() })
    storage.set('etabli.portefeuille', TOKEN)
    const wallet = createWallet()
    await wallet.getState().load()
    const before = seen.length
    expect(await wallet.getState().restore(code)).toBe(false)
    expect(seen).toHaveLength(before)
    expect(wallet.getState().note).toMatch(/pas valable/)
  })
})

describe('sans stockage du navigateur', () => {
  test('la navigation privée, qui refuse localStorage, empêche d’acheter plutôt que de perdre les crédits', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('refusé')
      },
      setItem: () => {
        throw new Error('refusé')
      },
    })
    const seen = server({ 'GET /api/wallet': () => OK({ exists: false, credits: 0, unlocks: [] }), 'POST /api/checkout': () => ({ body: { url: 'https://checkout.stripe.com/pay/x' } }) })
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().buy('c1000', '')
    expect(seen.some((r) => r.path === '/api/checkout')).toBe(false)
    expect(win.location.assign).not.toHaveBeenCalled()
    expect(wallet.getState().note).toMatch(/refuse de garder/)
  })

  test('un navigateur qui accepte d’écrire mais ne relit pas la valeur est traité comme sans stockage', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined })
    const seen = server({ 'GET /api/wallet': () => OK({ exists: false, credits: 0, unlocks: [] }), 'POST /api/checkout': () => ({ body: { url: 'https://checkout.stripe.com/pay/x' } }) })
    const wallet = createWallet()
    await wallet.getState().load()
    await wallet.getState().buy('c1000', '')
    expect(seen.some((r) => r.path === '/api/checkout')).toBe(false)
  })
})
