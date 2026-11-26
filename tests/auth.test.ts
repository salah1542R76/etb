import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createApi } from '../server/api'
import { createGuard } from '../server/guard'
import { openLedger } from '../server/ledger'
import { openLedgerOn, type Ledger } from '../server/ledger-core'
import { resendMailer, type Mail, type Mailer } from '../server/mail'
import { createPayments, type Gateway, type PaidSession, type StripeEvent } from '../server/payments'

const ANON = 'A'.repeat(43)
const idOf = (token: string) => createHash('sha256').update(token).digest('hex')
const guard = (perIp = 50) => createGuard({ perIp, windowMs: 60_000, daily: 500 })

function setup({ ledger = openLedger(), admins = [] as string[], mailer = true, mailGuard = guard(), now = () => Date.now() } = {}) {
  const sent: Mail[] = []
  const box: Mailer = { send: async (mail) => void sent.push(mail) }
  const gateway: Gateway = {
    mode: 'test',
    webhook: true,
    createCheckout: async (order) => ({ id: 'cs_test_made', url: `https://checkout.stripe.test/${order.wallet}` }),
    retrieve: async () => undefined,
    verify: async (raw, signature) => {
      if (signature !== 'bonne') throw new Error('Signature invalide')
      return JSON.parse(raw) as StripeEvent
    },
  }
  const payments = createPayments({ gateway, ledger, guard: guard(), ...(mailer ? { mailer: box } : {}), admins, mailGuard, now })
  const app = createApi({ client: undefined, guard: guard(), payments })
  return { app, ledger, sent, gateway }
}

type App = ReturnType<typeof setup>['app']
const post = (app: App, path: string, body: unknown, token?: string) =>
  app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { 'x-wallet': token } : {}) }, body: JSON.stringify(body) })
const wallet = async (app: App, token?: string) => (await app.request('/api/wallet', { headers: token ? { 'x-wallet': token } : {} })).json()
const lastCode = (sent: Mail[]) => /\b(\d{6})\b/.exec(sent.at(-1)?.text ?? '')?.[1] ?? ''

/** Demande un code, le lit dans l'e-mail reçu, se connecte : renvoie le jeton de session. */
async function login(ctx: ReturnType<typeof setup>, email: string, from?: string): Promise<string> {
  expect((await post(ctx.app, '/api/auth/start', { email })).status).toBe(200)
  const res = await post(ctx.app, '/api/auth/verify', { email, code: lastCode(ctx.sent) }, from)
  expect(res.status).toBe(200)
  return ((await res.json()) as { token: string }).token
}

const paid = (wallet: string, over: Partial<PaidSession> = {}): StripeEvent => ({ kind: 'paid', session: { id: 'cs_test_1', wallet, pack: 'c1000', paid: true, currency: 'eur', amount: 299, live: false, reference: wallet, paymentIntent: 'pi_1', ...over } })
const hook = (app: App, event: StripeEvent) => app.request('/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': 'bonne' }, body: JSON.stringify(event) })

describe('connexion par code reçu par e-mail', () => {
  test('le code part à l’adresse donnée, nettoyée, et le site annonce que la connexion existe', async () => {
    const ctx = setup()
    expect((await wallet(ctx.app)).login).toBe(true)
    const res = await post(ctx.app, '/api/auth/start', { email: '  Moi@Exemple.FR ' })
    expect(res.status).toBe(200)
    expect(ctx.sent).toHaveLength(1)
    expect(ctx.sent[0]!.to).toBe('moi@exemple.fr')
    expect(lastCode(ctx.sent)).toMatch(/^\d{6}$/)
  })

  test('une adresse invalide est refusée sans envoyer d’e-mail', async () => {
    const ctx = setup()
    for (const email of ['', 'pas-une-adresse', 'a@b', `${'x'.repeat(250)}@ex.fr`]) expect((await post(ctx.app, '/api/auth/start', { email })).status).toBe(400)
    expect(ctx.sent).toHaveLength(0)
  })

  test('pas deux codes de suite pour la même adresse en moins d’une minute', async () => {
    let t = 1_000_000
    const ctx = setup({ now: () => t })
    expect((await post(ctx.app, '/api/auth/start', { email: 'moi@ex.fr' })).status).toBe(200)
    expect((await post(ctx.app, '/api/auth/start', { email: 'moi@ex.fr' })).status).toBe(429)
    t += 61_000
    expect((await post(ctx.app, '/api/auth/start', { email: 'moi@ex.fr' })).status).toBe(200)
    expect(ctx.sent).toHaveLength(2)
  })

  test('le plafond d’envois par visiteur protège contre les rafales', async () => {
    const ctx = setup({ mailGuard: guard(2) })
    for (const n of [1, 2]) expect((await post(ctx.app, '/api/auth/start', { email: `u${n}@ex.fr` })).status).toBe(200)
    expect((await post(ctx.app, '/api/auth/start', { email: 'u3@ex.fr' })).status).toBe(429)
    expect(ctx.sent).toHaveLength(2)
  })

  test('un mauvais code est refusé, et après 5 essais même le bon ne marche plus', async () => {
    const ctx = setup()
    await post(ctx.app, '/api/auth/start', { email: 'moi@ex.fr' })
    const good = lastCode(ctx.sent)
    const bad = good === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++) expect((await post(ctx.app, '/api/auth/verify', { email: 'moi@ex.fr', code: bad })).status).toBe(400)
    expect((await post(ctx.app, '/api/auth/verify', { email: 'moi@ex.fr', code: good })).status).not.toBe(200)
  })

  test('un code expire au bout de 10 minutes et ne sert qu’une fois', async () => {
    let t = 1_000_000
    const ctx = setup({ now: () => t })
    await post(ctx.app, '/api/auth/start', { email: 'moi@ex.fr' })
    t += 10 * 60_000 + 1
    expect((await post(ctx.app, '/api/auth/verify', { email: 'moi@ex.fr', code: lastCode(ctx.sent) })).status).toBe(400)

    t += 61_000
    await post(ctx.app, '/api/auth/start', { email: 'moi@ex.fr' })
    const code = lastCode(ctx.sent)
    expect((await post(ctx.app, '/api/auth/verify', { email: 'moi@ex.fr', code })).status).toBe(200)
    expect((await post(ctx.app, '/api/auth/verify', { email: 'moi@ex.fr', code })).status).toBe(400)
  })

  test('connecté, on retrouve les mêmes crédits sur un autre appareil', async () => {
    const ctx = setup()
    const phone = await login(ctx, 'moi@ex.fr')
    const account = (await wallet(ctx.app, phone)) as { email: string }
    expect(account.email).toBe('moi@ex.fr')
    await hook(ctx.app, paid(await walletOf(ctx.ledger, phone)))
    const pc = await login(ctx, 'moi@ex.fr')
    expect(pc).not.toBe(phone)
    expect((await wallet(ctx.app, pc)).credits).toBe(1000)
    expect((await wallet(ctx.app, phone)).credits).toBe(1000)
  })

  test('un achat lancé connecté est crédité sur le compte', async () => {
    const ctx = setup()
    const token = await login(ctx, 'moi@ex.fr')
    const res = await post(ctx.app, '/api/checkout', { pack: 'c1000' }, token)
    const target = ((await res.json()) as { url: string }).url.split('/').at(-1)!
    expect(target).toBe(await walletOf(ctx.ledger, token))
    expect(target).not.toBe(idOf(token))
  })

  test('les crédits achetés avant de se connecter passent dans le compte, et le vieux code ne les ouvre plus', async () => {
    const ctx = setup()
    await hook(ctx.app, paid(idOf(ANON)))
    expect((await wallet(ctx.app, ANON)).credits).toBe(1000)
    const token = await login(ctx, 'moi@ex.fr', ANON)
    expect((await wallet(ctx.app, token)).credits).toBe(1000)
    expect((await wallet(ctx.app, ANON)).credits).toBe(0)
  })

  test('un paiement de l’appareil qui arrive après la connexion est crédité sur le compte', async () => {
    const ctx = setup()
    const token = await login(ctx, 'moi@ex.fr', ANON)
    await hook(ctx.app, paid(idOf(ANON), { id: 'cs_test_tard', paymentIntent: 'pi_tard' }))
    expect((await wallet(ctx.app, token)).credits).toBe(1000)
  })

  test('un remboursement d’un achat fait avant la connexion reprend les crédits sur le compte', async () => {
    const ctx = setup()
    await hook(ctx.app, paid(idOf(ANON)))
    const token = await login(ctx, 'moi@ex.fr', ANON)
    await hook(ctx.app, { kind: 'refunded', paymentIntent: 'pi_1' })
    expect((await wallet(ctx.app, token)).credits).toBe(0)
  })

  test('se connecter à un autre compte depuis une session ne mélange pas les deux comptes', async () => {
    const ctx = setup()
    const a = await login(ctx, 'a@ex.fr')
    await hook(ctx.app, paid(await walletOf(ctx.ledger, a)))
    const b = await login(ctx, 'b@ex.fr', a)
    expect((await wallet(ctx.app, b)).credits).toBe(0)
    expect((await wallet(ctx.app, a)).credits).toBe(1000)
  })

  test('se déconnecter rend le jeton inutile', async () => {
    const ctx = setup()
    const token = await login(ctx, 'moi@ex.fr')
    await hook(ctx.app, paid(await walletOf(ctx.ledger, token)))
    expect((await post(ctx.app, '/api/auth/logout', {}, token)).status).toBe(200)
    const after = await wallet(ctx.app, token)
    expect(after.email).toBeUndefined()
    expect(after.credits).toBe(0)
  })

  test('sans service d’e-mail, la connexion n’existe pas et le site ne la propose pas', async () => {
    const ctx = setup({ mailer: false })
    expect((await post(ctx.app, '/api/auth/start', { email: 'moi@ex.fr' })).status).toBe(404)
    expect((await wallet(ctx.app)).login).toBeUndefined()
  })

  test('les comptes et les sessions survivent à un redémarrage', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'etabli-auth-'))
    try {
      const file = join(dir, 'ledger.json')
      const first = setup({ ledger: openLedger(file) })
      const token = await login(first, 'moi@ex.fr')
      await hook(first.app, paid(await walletOf(first.ledger, token)))
      const second = setup({ ledger: openLedger(file) })
      const view = await wallet(second.app, token)
      expect(view.email).toBe('moi@ex.fr')
      expect(view.credits).toBe(1000)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('accès admin', () => {
  test('un e-mail admin débloque tout sans dépenser de crédits', async () => {
    const ctx = setup({ admins: ['moi@ex.fr'] })
    const token = await login(ctx, 'Moi@Ex.fr')
    const view = await wallet(ctx.app, token)
    expect(view.admin).toBe(true)
    const res = await post(ctx.app, '/api/wallet/unlock', { keys: { pc: 'abc123def0', confort: 'abc123def0' } }, token)
    expect(res.status).toBe(200)
    expect((await res.json()).paid).toBe(0)
    expect((await wallet(ctx.app, token)).credits).toBe(0)
  })

  test('un autre compte n’est pas admin', async () => {
    const ctx = setup({ admins: ['moi@ex.fr'] })
    const token = await login(ctx, 'autre@ex.fr')
    expect((await wallet(ctx.app, token)).admin).toBeUndefined()
    expect((await post(ctx.app, '/api/wallet/unlock', { keys: { pc: 'abc123def0' } }, token)).status).toBe(402)
  })

  test('sans connexion, personne n’est admin, même avec un jeton au hasard', async () => {
    const ctx = setup({ admins: ['moi@ex.fr'] })
    expect((await wallet(ctx.app, ANON)).admin).toBeUndefined()
  })

  test('le conseiller voit toute la config d’un admin', async () => {
    const ctx = setup({ admins: ['moi@ex.fr'] })
    const token = await login(ctx, 'moi@ex.fr')
    const payments = createPayments({ gateway: ctx.gateway, ledger: ctx.ledger, guard: guard(), admins: ['moi@ex.fr'] })
    expect(payments.unlocked(token, '')).toEqual({ pc: true, peripheriques: true, confort: true })
    expect(payments.unlocked(ANON, '')).toEqual({ pc: false, peripheriques: false, confort: false })
  })
})

describe('fautes de frappe dans l’adresse', () => {
  test('un domaine mal tapé est refusé avec la bonne adresse proposée, sans envoyer d’e-mail', async () => {
    const ctx = setup()
    for (const [typed, meant] of [['moi@gamil.com', 'moi@gmail.com'], ['Moi@Gmial.com', 'moi@gmail.com'], ['moi@gmail.con', 'moi@gmail.com'], ['moi@hotmial.fr', 'moi@hotmail.fr'], ['moi@outlok.com', 'moi@outlook.com']]) {
      const res = await post(ctx.app, '/api/auth/start', { email: typed })
      expect(res.status, typed).toBe(400)
      expect(((await res.json()) as { error: string }).error, typed).toContain(meant!)
    }
    expect(ctx.sent).toHaveLength(0)
  })

  test('les vraies adresses courantes et les domaines personnels passent', async () => {
    const ctx = setup({ mailGuard: guard(50) })
    const real = ['a@gmail.com', 'b@hotmail.fr', 'c@outlook.com', 'd@yahoo.fr', 'e@icloud.com', 'f@etbpc.fr', 'g@live.fr', 'h@orange.fr']
    for (const email of real) expect((await post(ctx.app, '/api/auth/start', { email })).status, email).toBe(200)
    expect(ctx.sent).toHaveLength(real.length)
  })
})

describe('défauts trouvés en relecture', () => {
  test('une adresse avec un nom affiché ou des chevrons est refusée', async () => {
    const ctx = setup()
    for (const email of ['x<bob@evil.com>', '"a"@ex.fr', 'a,b@ex.fr', 'a@ex.fr>']) expect((await post(ctx.app, '/api/auth/start', { email })).status).toBe(400)
    expect(ctx.sent).toHaveLength(0)
  })

  test('des demandes simultanées pour la même adresse n’envoient qu’un code', async () => {
    const ctx = setup()
    const answers = await Promise.all([1, 2, 3].map(() => post(ctx.app, '/api/auth/start', { email: 'moi@ex.fr' })))
    expect(answers.map((r) => r.status).sort()).toEqual([200, 429, 429])
    expect(ctx.sent).toHaveLength(1)
  })

  test('un envoi raté libère l’adresse : on peut redemander tout de suite', async () => {
    let fail = true
    const mailer: Mailer = { send: async () => { if (fail) throw new Error('panne') } }
    const payments = createPayments({ gateway: setup().gateway, ledger: openLedger(), guard: guard(), mailer })
    const app = createApi({ client: undefined, guard: guard(), payments })
    expect((await post(app, '/api/auth/start', { email: 'moi@ex.fr' })).status).toBe(502)
    fail = false
    expect((await post(app, '/api/auth/start', { email: 'moi@ex.fr' })).status).toBe(200)
  })

  test('un portefeuille d’appareil déjà versé dans un compte n’est jamais redirigé vers un autre', async () => {
    const ctx = setup()
    const a = await login(ctx, 'a@ex.fr', ANON)
    const b = await login(ctx, 'b@ex.fr', ANON)
    await hook(ctx.app, paid(idOf(ANON), { id: 'cs_test_tard', paymentIntent: 'pi_tard' }))
    expect((await wallet(ctx.app, a)).credits).toBe(1000)
    expect((await wallet(ctx.app, b)).credits).toBe(0)
  })

  test('une session de plus de 90 jours ne vaut plus rien', async () => {
    let t = 1_000_000_000_000
    const ledger = openLedgerOn({}, () => t)
    await ledger.login('moi@ex.fr', 'h'.repeat(64))
    expect(ledger.session('h'.repeat(64))?.email).toBe('moi@ex.fr')
    t += 91 * 24 * 3600_000
    expect(ledger.session('h'.repeat(64))).toBeUndefined()
  })
})

describe('envoi par Resend', () => {
  test('envoie l’e-mail à l’API de Resend avec la clé et l’expéditeur donnés', async () => {
    const calls: { url: string; init: RequestInit }[] = []
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, init })
      return new Response('{"id":"x"}', { status: 200 })
    }) as unknown as typeof fetch
    await resendMailer({ apiKey: 're_test', from: 'Établi <code@ex.fr>', fetch: fake }).send({ to: 'moi@ex.fr', subject: 'S', text: 'T' })
    expect(calls[0]!.url).toBe('https://api.resend.com/emails')
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer re_test')
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ from: 'Établi <code@ex.fr>', to: ['moi@ex.fr'], subject: 'S', text: 'T' })
  })

  test('un refus de Resend devient une erreur, que la connexion transforme en message clair', async () => {
    const refuse = (async () => new Response('domain not verified', { status: 403 })) as unknown as typeof fetch
    const mailer = resendMailer({ apiKey: 're_test', from: 'x@ex.fr', fetch: refuse })
    await expect(mailer.send({ to: 'moi@ex.fr', subject: 'S', text: 'T' })).rejects.toThrow(/403.*domain not verified/)
    const payments = createPayments({ gateway: setup().gateway, ledger: openLedger(), guard: guard(), mailer })
    const app = createApi({ client: undefined, guard: guard(), payments })
    expect((await post(app, '/api/auth/start', { email: 'moi@ex.fr' })).status).toBe(502)
  })
})

/** Le portefeuille qu'un jeton de session désigne, lu dans le registre. */
async function walletOf(ledger: Ledger, token: string): Promise<string> {
  return ledger.session(idOf(token))!.wallet
}
