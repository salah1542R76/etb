import { createHash } from 'node:crypto'
import { describe, expect, test, vi } from 'vitest'
import { ALL_OPEN, describeState, type Question } from '../server/advisor'
import { createApi } from '../server/api'
import { customise } from '../src/core/composer'
import { composeGear } from '../src/core/gearpicker'
import { fingerprint } from '../src/core/credits'
import { DEFAULT_PREFS } from '../src/core/model'
import { createGuard } from '../server/guard'
import { openLedger } from '../server/ledger'
import { createPayments, type Gateway, type PaidSession, type StripeEvent } from '../server/payments'

const TOKEN = 'T'.repeat(43)
const OTHER_TOKEN = 'U'.repeat(43)
const idOf = (token: string) => createHash('sha256').update(token).digest('hex')
const WALLET = idOf(TOKEN)

const guard = (perIp = 50) => createGuard({ perIp, windowMs: 60_000, daily: 500 })
const call = (body: unknown, token: string | null = TOKEN, extra: Record<string, string> = {}) => ({
  method: 'POST',
  headers: { 'content-type': 'application/json', ...(token ? { 'x-wallet': token } : {}), ...extra },
  body: typeof body === 'string' ? body : JSON.stringify(body),
})
const get = (token: string | null = TOKEN): RequestInit => ({ headers: token ? { 'x-wallet': token } : {} })

function fakeGateway(over: Partial<Gateway> = {}) {
  const sessions = new Map<string, PaidSession>()
  const orders: Parameters<Gateway['createCheckout']>[0][] = []
  const gateway: Gateway = {
    mode: 'test',
    webhook: true,
    createCheckout: async (order) => {
      orders.push(order)
      return { id: 'cs_test_made', url: 'https://checkout.stripe.test/pay/cs_test_made' }
    },
    retrieve: async (id) => sessions.get(id),
    verify: async (raw, signature) => {
      if (signature !== 'bonne') throw new Error('Signature invalide')
      return JSON.parse(raw) as StripeEvent
    },
    ...over,
  }
  return { gateway, sessions, orders }
}

const session = (over: Partial<PaidSession> = {}): PaidSession => ({ id: 'cs_test_1', wallet: WALLET, pack: 'c1000', paid: true, currency: 'eur', amount: 299, live: false, reference: WALLET, paymentIntent: 'pi_1', ...over })

function setup(gatewayOver: Partial<Gateway> = {}, payGuard = guard()) {
  const fake = fakeGateway(gatewayOver)
  const ledger = openLedger()
  const payments = createPayments({ gateway: fake.gateway, ledger, guard: payGuard })
  const app = createApi({ client: undefined, guard: guard(), payments })
  return { app, ledger, ...fake }
}

const hook = (app: ReturnType<typeof setup>['app'], event: StripeEvent, signature: string | null = 'bonne') =>
  app.request('/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', ...(signature ? { 'stripe-signature': signature } : {}) }, body: JSON.stringify(event) })

describe('état du paiement', () => {
  test('sans Stripe, le site le dit et reste ouvert', async () => {
    const app = createApi({ client: undefined, guard: guard() })
    expect(await (await app.request('/api/status')).json()).toEqual({ ai: false, payments: false })
    expect((await app.request('/api/wallet')).status).toBe(404)
  })

  test('avec Stripe, le mode (test ou réel) est annoncé, jamais la clé', async () => {
    const { app } = setup()
    expect(await (await app.request('/api/status')).json()).toEqual({ ai: false, payments: 'test' })
  })
})

describe('portefeuille', () => {
  test('un visiteur sans jeton ou avec un jeton inconnu a un portefeuille vide', async () => {
    const { app } = setup()
    const none = await (await app.request('/api/wallet', get(null))).json()
    expect(none).toEqual({ payments: 'test', exists: false, credits: 0, unlocks: [] })
    const unknown = await (await app.request('/api/wallet', get(OTHER_TOKEN))).json()
    expect(unknown.credits).toBe(0)
  })

  test('un jeton mal formé est traité comme un visiteur sans portefeuille', async () => {
    const { app } = setup()
    const res = await app.request('/api/wallet', get('court'))
    expect(res.status).toBe(200)
    expect((await res.json()).exists).toBe(false)
  })

  test('affiche les crédits du portefeuille du jeton', async () => {
    const { app, ledger } = setup()
    await ledger.grant(WALLET, 2000, 'cs_x')
    expect(await (await app.request('/api/wallet', get())).json()).toEqual({ payments: 'test', exists: true, credits: 2000, unlocks: [] })
    expect((await (await app.request('/api/wallet', get(OTHER_TOKEN))).json()).credits).toBe(0)
  })
})

describe('achat de crédits', () => {
  test('sans portefeuille : 401', async () => {
    const { app } = setup()
    expect((await app.request('/api/checkout', call({ pack: 'c1000' }, null))).status).toBe(401)
  })

  test.each(['gratuit', '', 42, null, '__proto__'])('paquet inconnu (%s) : 400', async (pack) => {
    const { app } = setup()
    expect((await app.request('/api/checkout', call({ pack }))).status).toBe(400)
  })

  test('crée la page de paiement avec le prix du serveur, pour le bon portefeuille', async () => {
    const { app, orders } = setup()
    const res = await app.request('/api/checkout', call({ pack: 'c5000', price: 1, cents: 1 }, TOKEN, { host: 'etabli.test' }))
    expect(res.status).toBe(200)
    expect((await res.json()).url).toBe('https://checkout.stripe.test/pay/cs_test_made')
    expect(orders).toHaveLength(1)
    expect(orders[0]!.pack).toMatchObject({ id: 'c5000', credits: 5000, cents: 700 })
    expect(orders[0]!.wallet).toBe(WALLET)
    expect(orders[0]!.wallet).not.toContain(TOKEN)
  })

  test('revient sur la config de la personne, et seulement sur le site', async () => {
    const { app, orders } = setup()
    await app.request('/api/checkout', call({ pack: 'c1000', back: 'v=achat&b=1700&gb=1000' }, TOKEN, { host: 'etabli.test' }))
    expect(orders[0]!.success).toBe('http://etabli.test/?v=achat&b=1700&gb=1000&achat=ok&session_id={CHECKOUT_SESSION_ID}')
    expect(orders[0]!.cancel).toBe('http://etabli.test/?v=achat&b=1700&gb=1000&achat=annule')
  })

  test('une adresse glissée dans le retour est ignorée', async () => {
    const { app, orders } = setup()
    for (const back of ['https://pirate.test/', '//pirate.test', 'a=<script>', 'x'.repeat(2000)]) {
      await app.request('/api/checkout', call({ pack: 'c1000', back }, TOKEN, { host: 'etabli.test' }))
    }
    for (const order of orders) {
      expect(order.success).toBe('http://etabli.test/?achat=ok&session_id={CHECKOUT_SESSION_ID}')
      expect(order.cancel).toBe('http://etabli.test/?achat=annule')
    }
    expect(orders).toHaveLength(4)
  })

  test('les réglages achat et session_id du retour sont écartés, pas doublés', async () => {
    const { app, orders } = setup()
    await app.request('/api/checkout', call({ pack: 'c1000', back: 'b=1700&achat=ok&session_id=cs_test_vieux' }, TOKEN, { host: 'etabli.test' }))
    expect(orders[0]!.success).toBe('http://etabli.test/?b=1700&achat=ok&session_id={CHECKOUT_SESSION_ID}')
  })

  test('l’adresse publique du site, quand elle est donnée, gagne sur l’en-tête Host', async () => {
    const fake = fakeGateway()
    const payments = createPayments({ gateway: fake.gateway, ledger: openLedger(), guard: guard(), publicUrl: 'https://etabli.example/' })
    const app = createApi({ client: undefined, guard: guard(), payments })
    await app.request('/api/checkout', call({ pack: 'c1000' }, TOKEN, { host: 'pirate.test' }))
    expect(fake.orders[0]!.success).toBe('https://etabli.example/?achat=ok&session_id={CHECKOUT_SESSION_ID}')
  })

  test('derrière un hébergeur en https, le retour reste en https', async () => {
    const { app, orders } = setup()
    await app.request('/api/checkout', call({ pack: 'c1000' }, TOKEN, { host: 'etabli.test', 'x-forwarded-proto': 'https' }))
    expect(orders[0]!.success.startsWith('https://etabli.test/')).toBe(true)
  })

  test('Stripe qui ne répond pas : 502 en français, sans détail technique', async () => {
    const { app } = setup({
      createCheckout: async () => {
        throw new Error('sk_test_secret exploded')
      },
    })
    const res = await app.request('/api/checkout', call({ pack: 'c1000' }))
    expect(res.status).toBe(502)
    const text = JSON.stringify(await res.json())
    expect(text).toMatch(/paiement/i)
    expect(text).not.toContain('sk_test')
  })

  test('trop d’achats lancés d’affilée : 429', async () => {
    const { app } = setup({}, guard(2))
    const statuses: number[] = []
    for (let i = 0; i < 4; i++) statuses.push((await app.request('/api/checkout', call({ pack: 'c1000' }))).status)
    expect(statuses).toEqual([200, 200, 429, 429])
  })
})

describe('retour de la page de paiement', () => {
  test('un achat payé ajoute ses crédits, une seule fois', async () => {
    const { app, sessions } = setup()
    sessions.set('cs_test_1', session())
    const first = await (await app.request('/api/credits/confirm', call({ session: 'cs_test_1' }))).json()
    expect(first).toMatchObject({ credited: 1000, credits: 1000 })
    const second = await (await app.request('/api/credits/confirm', call({ session: 'cs_test_1' }))).json()
    expect(second).toMatchObject({ credited: 0, credits: 1000 })
  })

  test('un achat pas encore payé ne donne rien', async () => {
    const { app, sessions } = setup()
    sessions.set('cs_test_1', session({ paid: false }))
    const res = await app.request('/api/credits/confirm', call({ session: 'cs_test_1' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ credited: 0, pending: true, credits: 0 })
  })

  test('un achat inconnu : 404', async () => {
    const { app } = setup()
    expect((await app.request('/api/credits/confirm', call({ session: 'cs_test_nope' }))).status).toBe(404)
  })

  test.each(['', 'abc', 'cs_test_', 'cs_test_a b', 42, null])('un identifiant d’achat invalide (%s) : 400', async (id) => {
    const { app } = setup()
    expect((await app.request('/api/credits/confirm', call({ session: id }))).status).toBe(400)
  })

  test('une autre monnaie ou un paquet inconnu ne donne rien', async () => {
    const { app, sessions } = setup()
    sessions.set('cs_test_1', session({ currency: 'usd' }))
    sessions.set('cs_test_2', session({ id: 'cs_test_2', pack: 'offert' }))
    expect(await (await app.request('/api/credits/confirm', call({ session: 'cs_test_1' }))).json()).toMatchObject({ credited: 0 })
    expect(await (await app.request('/api/credits/confirm', call({ session: 'cs_test_2' }))).json()).toMatchObject({ credited: 0 })
  })

  test.each([
    ['un montant différent du prix du paquet', { amount: 100 }],
    ['un achat fait en mode réel sur un serveur de test', { live: true }],
    ['une référence qui n’est pas le portefeuille', { reference: 'autre' }],
  ])('%s ne donne rien', async (_why, over) => {
    const { app, sessions } = setup()
    sessions.set('cs_test_1', session(over))
    expect(await (await app.request('/api/credits/confirm', call({ session: 'cs_test_1' }))).json()).toMatchObject({ credited: 0, credits: 0, rejected: true })
  })

  test('un achat payé mais refusé est signalé dans les journaux avec sa raison, jamais en silence', async () => {
    const { app, sessions } = setup()
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    sessions.set('cs_test_1', session({ amount: 100 }))
    await app.request('/api/credits/confirm', call({ session: 'cs_test_1' }))
    await hook(app, { kind: 'paid', session: session({ id: 'cs_test_2', pack: 'offert' }) })
    const lines = error.mock.calls.map((c) => String(c[0]))
    error.mockRestore()
    expect(lines.some((l) => l.includes('cs_test_1') && l.includes('montant'))).toBe(true)
    expect(lines.some((l) => l.includes('cs_test_2') && l.includes('paquet'))).toBe(true)
  })

  test('les crédits vont au portefeuille de l’achat, même si un autre visiteur confirme', async () => {
    const { app, sessions, ledger } = setup()
    sessions.set('cs_test_1', session())
    const res = await (await app.request('/api/credits/confirm', call({ session: 'cs_test_1' }, OTHER_TOKEN))).json()
    expect(res).toMatchObject({ credited: 0, credits: 0 })
    expect(ledger.view(WALLET).credits).toBe(1000)
  })
})

describe('webhook Stripe', () => {
  test('une signature fausse ou absente est refusée sans rien créditer', async () => {
    const { app, ledger } = setup()
    const event: StripeEvent = { kind: 'paid', session: session() }
    expect((await hook(app, event, 'fausse')).status).toBe(400)
    expect((await hook(app, event, null)).status).toBe(400)
    expect(ledger.view(WALLET).credits).toBe(0)
  })

  test('un paiement confirmé ajoute les crédits, et le revoir ne les double pas', async () => {
    const { app, ledger, sessions } = setup()
    const event: StripeEvent = { kind: 'paid', session: session() }
    expect((await hook(app, event)).status).toBe(200)
    expect((await hook(app, event)).status).toBe(200)
    expect(ledger.view(WALLET).credits).toBe(1000)
    sessions.set('cs_test_1', session())
    expect(await (await app.request('/api/credits/confirm', call({ session: 'cs_test_1' }))).json()).toMatchObject({ credited: 0, credits: 1000 })
  })

  test('un paiement pas encore encaissé ne donne rien', async () => {
    const { app, ledger } = setup()
    await hook(app, { kind: 'paid', session: session({ paid: false }) })
    expect(ledger.view(WALLET).credits).toBe(0)
  })

  test('un remboursement reprend les crédits', async () => {
    const { app, ledger } = setup()
    await hook(app, { kind: 'paid', session: session() })
    expect((await hook(app, { kind: 'refunded', paymentIntent: 'pi_1' })).status).toBe(200)
    expect(ledger.view(WALLET).credits).toBe(0)
  })

  test('un remboursement qui arrive avant l’achat empêche l’achat de donner des crédits', async () => {
    const { app, ledger, sessions } = setup()
    await hook(app, { kind: 'refunded', paymentIntent: 'pi_1' })
    await hook(app, { kind: 'paid', session: session() })
    sessions.set('cs_test_1', session())
    await app.request('/api/credits/confirm', call({ session: 'cs_test_1' }))
    expect(ledger.view(WALLET).credits).toBe(0)
  })

  test('un événement trop gros pour les routes ordinaires passe quand même par le webhook', async () => {
    const { app } = setup()
    const res = await app.request('/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': 'bonne' }, body: JSON.stringify({ kind: 'other', filler: 'x'.repeat(100_000) }) })
    expect(res.status).toBe(200)
    const other = await app.request('/api/checkout', call({ pack: 'c1000', back: 'x'.repeat(100_000) }))
    expect(other.status).toBe(413)
  })

  test('un événement qui ne nous concerne pas reçoit 200 pour que Stripe n’insiste pas', async () => {
    const { app } = setup()
    expect((await hook(app, { kind: 'other' })).status).toBe(200)
  })

  test('sans secret de webhook, la route le dit', async () => {
    const { app } = setup({ webhook: false })
    expect((await hook(app, { kind: 'other' })).status).toBe(503)
  })

  test('un disque qui échoue renvoie 500 pour que Stripe réessaie', async () => {
    const fake = fakeGateway()
    const ledger = openLedger()
    ledger.grant = async () => {
      throw new Error('disque plein')
    }
    const app = createApi({ client: undefined, guard: guard(), payments: createPayments({ gateway: fake.gateway, ledger, guard: guard() }) })
    expect((await hook(app as never, { kind: 'paid', session: session() })).status).toBe(500)
  })
})

describe('déblocage', () => {
  const keys = { pc: 'abc123def0' }

  test('sans portefeuille : 401', async () => {
    const { app } = setup()
    expect((await app.request('/api/wallet/unlock', call({ keys }, null))).status).toBe(401)
  })

  test.each<[unknown, string]>([
    [{ keys: { pc: 'ABC' } }, 'empreinte trop courte ou en majuscules'],
    [{ keys: { pc: 'abc123def0', cave: 'abc123def0' } }, 'section inconnue'],
    [{ keys: { pc: 12345678 } }, 'empreinte pas du texte'],
    [{ keys: 'tout' }, 'clés pas un objet'],
    [{}, 'sans clés'],
  ])('demande invalide : 400 (%#)', async (body, _why) => {
    const { app } = setup()
    expect((await app.request('/api/wallet/unlock', call(body))).status).toBe(400)
  })

  test('pas assez de crédits : 402 avec ce qui manque', async () => {
    const { app, ledger } = setup()
    await ledger.grant(WALLET, 300, 'cs_x')
    const res = await app.request('/api/wallet/unlock', call({ keys }))
    expect(res.status).toBe(402)
    expect(await res.json()).toMatchObject({ need: 500, credits: 300 })
  })

  test('assez de crédits : le PC est débloqué et les crédits baissent de 500', async () => {
    const { app, ledger } = setup()
    await ledger.grant(WALLET, 1000, 'cs_x')
    const res = await app.request('/api/wallet/unlock', call({ keys }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ paid: 500, credits: 500, unlocks: ['pc:abc123def0'] })
  })

  test('le setup complet d’un coup coûte 1000', async () => {
    const { app, ledger } = setup()
    await ledger.grant(WALLET, 1000, 'cs_x')
    const res = await (await app.request('/api/wallet/unlock', call({ keys: { pc: 'aaaaaaaaaa', peripheriques: 'bbbbbbbbbb', confort: 'cccccccccc' } }))).json()
    expect(res).toMatchObject({ paid: 1000, credits: 0 })
  })
})

describe('le conseiller Claude ne révèle pas ce qui est verrouillé', () => {
  const build = customise(DEFAULT_PREFS, {}, {})
  const gear = composeGear(DEFAULT_PREFS, { categories: ['ecran', 'clavier', 'souris', 'bureau', 'chaise'], caps: {}, custom: {}, choice: {} })

  test('tout verrouillé : seuls le processeur, la carte graphique, l’écran et la chaise sont décrits', () => {
    const text = describeState('g=ecran,clavier,souris,bureau,chaise', { pc: false, peripheriques: false, confort: false })
    const ids = (list: { id: string }[]) => list.map((x) => x.id)
    for (const hidden of build.lines.filter((l) => !['cpu', 'gpu'].includes(l.part.kind))) expect(text, hidden.part.id).not.toContain(hidden.part.id)
    expect(text).toContain(build.parts.cpu.id)
    expect(text).toContain(build.parts.gpu.id)
    for (const line of gear.lines) {
      const shown = line.category === 'ecran' || line.category === 'chaise'
      expect(text.includes(line.item.id), line.item.id).toBe(shown)
    }
    expect(text).toMatch(/pièces verrouillées/)
    expect(text).toMatch(/articles verrouillés/)
    expect(ids(build.lines.map((l) => l.part)).length).toBeGreaterThan(2)
  })

  test('tout payé : tout est décrit', () => {
    const text = describeState('g=ecran,clavier,souris,bureau,chaise', ALL_OPEN)
    for (const line of build.lines) expect(text).toContain(line.part.id)
    expect(text).not.toMatch(/verrouillé/)
  })

  test('décocher des catégories ne fait pas apparaître d’autres articles dans le texte envoyé', () => {
    const text = describeState('g=clavier,souris,bureau', { pc: false, peripheriques: false, confort: false })
    for (const line of composeGear(DEFAULT_PREFS, { categories: ['clavier', 'souris', 'bureau'], caps: {}, custom: {}, choice: {} }).lines) expect(text).not.toContain(line.item.id)
  })

  const askWith = async (payWallet: boolean) => {
    const seen: Question[] = []
    const fake = fakeGateway()
    const ledger = openLedger()
    if (payWallet) {
      await ledger.grant(WALLET, 1000, 'cs_x')
      await ledger.unlock(WALLET, { pc: fingerprint(DEFAULT_PREFS, 'pc') })
    }
    const app = createApi({
      client: {} as never,
      guard: guard(),
      payments: createPayments({ gateway: fake.gateway, ledger, guard: guard() }),
      advise: async (_c, q) => {
        seen.push(q)
        return { reply: 'ok', prefs: {}, parts: [], gear: [] }
      },
    })
    const res = await app.request('/api/advisor', call({ message: 'quelle est ma carte mère ?', history: [], state: '' }))
    expect(res.status).toBe(200)
    return seen[0]!
  }

  test('par la route : sans paiement le PC est verrouillé pour le conseiller', async () => {
    expect((await askWith(false)).unlocked).toEqual({ pc: false, peripheriques: false, confort: false })
  })

  test('par la route : le PC payé est ouvert, le reste reste verrouillé', async () => {
    expect((await askWith(true)).unlocked).toEqual({ pc: true, peripheriques: false, confort: false })
  })

  test('sans paiement sur le site, rien n’est masqué', async () => {
    const seen: Question[] = []
    const app = createApi({ client: {} as never, guard: guard(), advise: async (_c, q) => (seen.push(q), { reply: 'ok', prefs: {}, parts: [], gear: [] }) })
    await app.request('/api/advisor', call({ message: 'bonjour', history: [], state: '' }))
    expect(seen[0]!.unlocked).toBeUndefined()
  })
})
