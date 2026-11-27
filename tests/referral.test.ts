import { createHash } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { REFERRAL, REFERRAL_CODE } from '../src/core/referral'
import { createApi } from '../server/api'
import { createGuard } from '../server/guard'
import { openLedgerOn, sameInbox, type Ledger } from '../server/ledger-core'
import type { Mail, Mailer } from '../server/mail'
import { createPayments, type Gateway, type PaidSession, type StripeEvent } from '../server/payments'

const idOf = (token: string) => createHash('sha256').update(token).digest('hex')
const guard = () => createGuard({ perIp: 500, windowMs: 60_000, daily: 5000 })
const DEVICE_A = 'a'.repeat(40)
const DEVICE_B = 'b'.repeat(40)

function setup({ ledger = openLedgerOn(), now = () => Date.now() }: { ledger?: Ledger; now?: () => number } = {}) {
  const sent: Mail[] = []
  const box: Mailer = { send: async (mail) => void sent.push(mail) }
  const sessions = new Map<string, PaidSession>()
  const gateway: Gateway = {
    mode: 'test',
    webhook: true,
    createCheckout: async () => ({ id: 'cs_test_made', url: 'https://checkout.stripe.test/x' }),
    retrieve: async (id) => sessions.get(id),
    verify: async (raw, signature) => {
      if (signature !== 'bonne') throw new Error('Signature invalide')
      return JSON.parse(raw) as StripeEvent
    },
  }
  const payments = createPayments({ gateway, ledger, guard: guard(), mailer: box, mailGuard: guard(), publicUrl: 'https://etbpc.fr', now })
  const app = createApi({ client: undefined, guard: guard(), payments })
  return { app, ledger, sent, sessions }
}
type Ctx = ReturnType<typeof setup>

const post = (ctx: Ctx, path: string, body: unknown, token?: string) =>
  ctx.app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { 'x-wallet': token } : {}) }, body: JSON.stringify(body) })
const credits = async (ctx: Ctx, token: string) => ((await (await ctx.app.request('/api/wallet', { headers: { 'x-wallet': token } })).json()) as { credits: number }).credits
const walletOf = (ctx: Ctx, token: string) => ctx.ledger.session(idOf(token))!.wallet

/** Se connecte par code, avec ce que l'appareil garde (code de parrainage, identifiant d'appareil, jeton). */
async function login(ctx: Ctx, email: string, extra: { parrain?: string; appareil?: string; token?: string } = {}) {
  await post(ctx, '/api/auth/start', { email })
  const code = /\b(\d{6})\b/.exec(ctx.sent.at(-1)!.text)![1]
  const res = await post(ctx, '/api/auth/verify', { email, code, parrain: extra.parrain, appareil: extra.appareil }, extra.token)
  expect(res.status).toBe(200)
  return (await res.json()) as { token: string; parrain?: string }
}

async function linkOf(ctx: Ctx, token: string, appareil?: string) {
  const res = await ctx.app.request('/api/parrainage', { headers: { 'x-wallet': token, ...(appareil ? { 'x-appareil': appareil } : {}) } })
  expect(res.status).toBe(200)
  return (await res.json()) as { code: string; link: string; invited: number; rewards: { state: string; credits: number }[]; mine?: string }
}

let n = 0
const paid = (wallet: string, over: Partial<PaidSession> = {}): PaidSession => {
  n++
  return { id: `cs_test_${n}`, wallet, pack: 'c1000', paid: true, currency: 'eur', amount: 299, live: false, reference: wallet, paymentIntent: `pi_${n}`, ...over }
}
const hook = (ctx: Ctx, event: StripeEvent) => ctx.app.request('/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'stripe-signature': 'bonne' }, body: JSON.stringify(event) })
const buy = async (ctx: Ctx, token: string, over: Partial<PaidSession> = {}) => {
  const s = paid(walletOf(ctx, token), over)
  expect((await hook(ctx, { kind: 'paid', session: s })).status).toBe(200)
  return s
}

/** Un parrain connecté sur son appareil, avec son lien. */
async function referrer(ctx: Ctx, email = 'parrain@ex.fr') {
  const { token } = await login(ctx, email, { appareil: DEVICE_A })
  const { code } = await linkOf(ctx, token, DEVICE_A)
  return { token, code }
}

describe('lien de parrainage', () => {
  test('réservé aux comptes connectés', async () => {
    const ctx = setup()
    expect((await ctx.app.request('/api/parrainage')).status).toBe(401)
    expect((await ctx.app.request('/api/parrainage', { headers: { 'x-wallet': 'Z'.repeat(43) } })).status).toBe(401)
  })

  test('un code court, aléatoire, stable, sur l’adresse publique du site', async () => {
    const ctx = setup()
    const { token } = await login(ctx, 'moi@ex.fr')
    const first = await linkOf(ctx, token)
    expect(first.code).toMatch(REFERRAL_CODE)
    expect(first.link).toBe(`https://etbpc.fr/?parrain=${first.code}`)
    expect((await linkOf(ctx, token)).code).toBe(first.code)
    const other = await login(ctx, 'autre@ex.fr')
    expect((await linkOf(ctx, other.token)).code).not.toBe(first.code)
    expect(first).toMatchObject({ invited: 0, rewards: [] })
  })

  test('sans connexion par e-mail sur le serveur, pas de parrainage', async () => {
    const ledger = openLedgerOn()
    const gateway = { mode: 'test', webhook: false } as Gateway
    const app = createApi({ client: undefined, guard: guard(), payments: createPayments({ gateway, ledger, guard: guard() }) })
    expect((await app.request('/api/parrainage')).status).toBe(404)
  })
})

describe('récompense au premier achat payé', () => {
  test('rien à l’inscription ; au premier achat, 500 au parrain et 200 au filleul, une seule fois', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    const f = await login(ctx, 'filleul@ex.fr', { parrain: p.code, appareil: DEVICE_B })
    expect(f.parrain).toBe('ok')
    expect(await credits(ctx, p.token)).toBe(0)
    expect(await credits(ctx, f.token)).toBe(0)
    expect((await linkOf(ctx, p.token)).rewards).toEqual([expect.objectContaining({ state: 'pending', credits: REFERRAL.referrer })])

    await buy(ctx, f.token)
    expect(await credits(ctx, f.token)).toBe(1000 + REFERRAL.referee)
    expect(await credits(ctx, p.token)).toBe(REFERRAL.referrer)
    const view = await linkOf(ctx, p.token)
    expect(view.invited).toBe(1)
    expect(view.rewards).toEqual([expect.objectContaining({ state: 'earned', credits: 500 })])
    expect((await linkOf(ctx, f.token)).mine).toBe('earned')

    await buy(ctx, f.token)
    expect(await credits(ctx, f.token)).toBe(2000 + REFERRAL.referee)
    expect(await credits(ctx, p.token)).toBe(REFERRAL.referrer)
  })

  test('le webhook et le retour de paiement arrivent ensemble : un seul crédit, une seule récompense', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    const f = await login(ctx, 'filleul@ex.fr', { parrain: p.code })
    const s = paid(walletOf(ctx, f.token))
    ctx.sessions.set(s.id, s)
    await Promise.all([hook(ctx, { kind: 'paid', session: s }), post(ctx, '/api/credits/confirm', { session: s.id }, f.token), hook(ctx, { kind: 'paid', session: s }), post(ctx, '/api/credits/confirm', { session: s.id }, f.token)])
    expect(await credits(ctx, f.token)).toBe(1200)
    expect(await credits(ctx, p.token)).toBe(500)
    expect(ctx.ledger.journal().filter((e) => e.ref.startsWith('parrainage:'))).toHaveLength(2)
  })

  test('un paiement du mauvais mode Stripe n’est pas crédité, donc ne récompense rien', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    const f = await login(ctx, 'filleul@ex.fr', { parrain: p.code })
    await buy(ctx, f.token, { live: true })
    expect(await credits(ctx, f.token)).toBe(0)
    expect(await credits(ctx, p.token)).toBe(0)
    expect((await linkOf(ctx, f.token)).mine).toBe('pending')
  })
})

describe('remboursement et contestation', () => {
  test('rembourser l’achat qui a déclenché la récompense la reprend aux deux, et le parrainage ne revient jamais', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    const f = await login(ctx, 'filleul@ex.fr', { parrain: p.code })
    const s = await buy(ctx, f.token)
    await hook(ctx, { kind: 'refunded', paymentIntent: s.paymentIntent! })
    expect(await credits(ctx, f.token)).toBe(0)
    expect(await credits(ctx, p.token)).toBe(0)
    expect((await linkOf(ctx, p.token)).rewards).toEqual([expect.objectContaining({ state: 'revoked', credits: 0 })])
    // Le même remboursement revu ne reprend rien de plus, et un nouvel achat ne relance pas la récompense.
    await hook(ctx, { kind: 'refunded', paymentIntent: s.paymentIntent! })
    await buy(ctx, f.token)
    expect(await credits(ctx, f.token)).toBe(1000)
    expect(await credits(ctx, p.token)).toBe(0)
  })

  test('une récompense déjà dépensée n’est reprise que sur ce qui reste, sans solde négatif', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    await buy(ctx, p.token)
    const f = await login(ctx, 'filleul@ex.fr', { parrain: p.code })
    const s = await buy(ctx, f.token)
    expect(await credits(ctx, p.token)).toBe(1500)
    await post(ctx, '/api/wallet/unlock', { keys: { pc: 'abcdef', peripheriques: 'abcdef', confort: 'abcdef' } }, p.token)
    expect(await credits(ctx, p.token)).toBe(500)
    await ctx.ledger.revoke(s.paymentIntent!)
    expect(await credits(ctx, p.token)).toBe(0)
  })

  test('rien à reprendre au parrain : pas de ligne à 0 au journal', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    const f = await login(ctx, 'filleul@ex.fr', { parrain: p.code })
    const s = await buy(ctx, f.token)
    await post(ctx, '/api/wallet/unlock', { keys: { pc: 'abcdef' } }, p.token)
    expect(await credits(ctx, p.token)).toBe(0)
    await ctx.ledger.revoke(s.paymentIntent!)
    const mine = ctx.ledger.journal().filter((e) => e.wallet === walletOf(ctx, p.token) && e.kind === 'revoke')
    expect(mine).toEqual([])
    expect(ctx.ledger.journal().some((e) => e.kind === 'revoke' && e.delta === 0)).toBe(false)
  })

  test('rembourser un autre achat du filleul ne touche pas à la récompense', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    const f = await login(ctx, 'filleul@ex.fr', { parrain: p.code })
    await buy(ctx, f.token)
    const second = await buy(ctx, f.token)
    await hook(ctx, { kind: 'refunded', paymentIntent: second.paymentIntent! })
    expect(await credits(ctx, f.token)).toBe(1200)
    expect(await credits(ctx, p.token)).toBe(500)
  })

  test('un remboursement vu avant l’achat : l’achat ne donne rien et ne récompense personne', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    const f = await login(ctx, 'filleul@ex.fr', { parrain: p.code })
    const s = paid(walletOf(ctx, f.token))
    await hook(ctx, { kind: 'refunded', paymentIntent: s.paymentIntent! })
    await hook(ctx, { kind: 'paid', session: s })
    expect(await credits(ctx, f.token)).toBe(0)
    expect(await credits(ctx, p.token)).toBe(0)
  })
})

describe('anti-abus', () => {
  test('la même boîte mail sous une autre écriture ne se parraine pas', async () => {
    expect(sameInbox('jean.dupont@gmail.com', 'jeandupont+etabli@googlemail.com')).toBe(true)
    expect(sameInbox('jean+a@ex.fr', 'jean@ex.fr')).toBe(true)
    expect(sameInbox('jean.dupont@ex.fr', 'jeandupont@ex.fr')).toBe(false)
    const ctx = setup()
    const p = await referrer(ctx, 'jean.dupont@gmail.com')
    expect((await login(ctx, 'jeandupont+2@gmail.com', { parrain: p.code })).parrain).toBe('soi')
  })

  test('un appareil qui a ouvert le lien du parrain ne peut pas créer de filleul', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    await post(ctx, '/api/auth/logout', {}, p.token)
    const f = await login(ctx, 'second@ex.fr', { parrain: p.code, appareil: DEVICE_A })
    expect(f.parrain).toBe('soi')
    await buy(ctx, f.token)
    expect(await credits(ctx, f.token)).toBe(1000)
    expect(await credits(ctx, p.token)).toBe(0)
  })

  test('un appareil connecté au parrain qui ouvre un autre compte ne crée pas de filleul', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    expect((await login(ctx, 'second@ex.fr', { parrain: p.code, token: p.token })).parrain).toBe('soi')
  })

  test('un portefeuille d’appareil déjà versé dans le compte du parrain ne crée pas de filleul', async () => {
    const ledger = openLedgerOn()
    const device = idOf('D'.repeat(43))
    await ledger.login('parrain@ex.fr', idOf('S'.repeat(43)), device)
    const { code } = await ledger.referral('parrain@ex.fr')
    expect((await ledger.login('filleul@ex.fr', idOf('S2'.repeat(22)), device, { invite: code })).referral).toBe('soi')
    expect((await ledger.login('filleul2@ex.fr', idOf('S3'.repeat(22)), undefined, { invite: code, current: device })).referral).toBe('soi')
  })

  test('seule la création du compte compte : un compte existant ne se fait pas parrainer, et un parrain reste le même pour toujours', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    const other = await referrer(ctx, 'autre@ex.fr')
    await login(ctx, 'deja@ex.fr')
    expect((await login(ctx, 'deja@ex.fr', { parrain: p.code })).parrain).toBe('compte')
    expect((await login(ctx, 'filleul@ex.fr', { parrain: p.code })).parrain).toBe('ok')
    expect((await login(ctx, 'filleul@ex.fr', { parrain: other.code })).parrain).toBe('compte')
    expect((await linkOf(ctx, other.token)).invited).toBe(0)
  })

  test('déjà client avant l’invitation : pas de parrainage', async () => {
    const ctx = setup()
    const p = await referrer(ctx)
    const anon = 'N'.repeat(43)
    await hook(ctx, { kind: 'paid', session: paid(idOf(anon)) })
    expect((await login(ctx, 'client@ex.fr', { parrain: p.code, token: anon })).parrain).toBe('client')
  })

  test('un code inconnu ou mal formé est ignoré, la connexion marche', async () => {
    const ctx = setup()
    expect((await login(ctx, 'a@ex.fr', { parrain: 'zzzzzzzz' })).parrain).toBe('inconnu')
    const bad = await login(ctx, 'b@ex.fr', { parrain: '<script>', appareil: 'court' })
    expect(bad.parrain).toBeUndefined()
  })

  test(`plafond : ${REFERRAL.perMonth} récompenses de parrain par 30 jours, au-delà seul le filleul reçoit son bonus`, async () => {
    let t = 1_000_000_000
    const ctx = setup({ now: () => t, ledger: openLedgerOn({}, () => t) })
    const p = await referrer(ctx)
    for (let i = 0; i <= REFERRAL.perMonth; i++) {
      t += 61_000
      const f = await login(ctx, `f${i}@ex.fr`, { parrain: p.code })
      await buy(ctx, f.token)
    }
    expect(await credits(ctx, p.token)).toBe(REFERRAL.perMonth * REFERRAL.referrer)
    const view = await linkOf(ctx, p.token)
    expect(view.rewards.filter((r) => r.state === 'refused')).toHaveLength(1)
    expect(view.rewards.find((r) => r.state === 'refused')!.credits).toBe(0)
    // Le dernier filleul a bien les crédits promis, et un deuxième achat ne relance rien.
    const lastLogin = await login(ctx, `f${REFERRAL.perMonth}@ex.fr`)
    const last = ctx.ledger.session(idOf(lastLogin.token))!
    expect(ctx.ledger.view(last.wallet).credits).toBe(1000 + REFERRAL.referee)
    expect((await linkOf(ctx, lastLogin.token)).mine).toBe('earned')
    await buy(ctx, lastLogin.token)
    expect(ctx.ledger.view(last.wallet).credits).toBe(2000 + REFERRAL.referee)
    expect(await credits(ctx, p.token)).toBe(REFERRAL.perMonth * REFERRAL.referrer)
    // 30 jours plus tard, le plafond se libère pour les nouveaux filleuls.
    t += REFERRAL.windowMs
    const later = await login(ctx, 'tard@ex.fr', { parrain: p.code })
    await buy(ctx, later.token)
    expect(await credits(ctx, p.token)).toBe((REFERRAL.perMonth + 1) * REFERRAL.referrer)
  })

  test('plafond atteint puis achat remboursé : le bonus du filleul est repris, le parrain ne perd rien', async () => {
    let t = 1_000_000_000
    const ctx = setup({ now: () => t, ledger: openLedgerOn({}, () => t) })
    const p = await referrer(ctx)
    let last: { token: string } | undefined
    let s: PaidSession | undefined
    for (let i = 0; i <= REFERRAL.perMonth; i++) {
      t += 61_000
      last = await login(ctx, `f${i}@ex.fr`, { parrain: p.code })
      s = await buy(ctx, last.token)
    }
    await hook(ctx, { kind: 'refunded', paymentIntent: s!.paymentIntent! })
    await hook(ctx, { kind: 'refunded', paymentIntent: s!.paymentIntent! })
    expect(await credits(ctx, last!.token)).toBe(0)
    expect(await credits(ctx, p.token)).toBe(REFERRAL.perMonth * REFERRAL.referrer)
    expect((await linkOf(ctx, last!.token)).mine).toBe('revoked')
  })

  test("des identifiants d'appareil inventés ne forcent pas une écriture du registre à chaque ouverture", async () => {
    let writes = 0
    const ctx = setup({ ledger: openLedgerOn({ write: async () => void writes++ }) })
    const { token } = await login(ctx, 'p@ex.fr')
    const before = writes
    for (let i = 0; i < 30; i++) await linkOf(ctx, token, i.toString(16).padStart(40, 'c'))
    expect(writes - before).toBeLessThanOrEqual(10)
  })
})

describe('registre', () => {
  test('un registre écrit avant le parrainage se lit toujours', () => {
    const old = JSON.stringify({ v: 1, wallets: { w: { credits: 30, unlocks: [], since: 1 } }, grants: {}, journal: [], voided: [], accounts: { 'a@ex.fr': { wallet: 'w', since: 1 } }, sessions: {}, merged: {} })
    const ledger = openLedgerOn({ initial: old })
    expect(ledger.view('w').credits).toBe(30)
  })

  test('le parrainage survit à une relecture du registre', async () => {
    const ledger = openLedgerOn()
    await ledger.login('p@ex.fr', idOf('P'.repeat(43)))
    const { code } = await ledger.referral('p@ex.fr', 'appareil')
    await ledger.login('f@ex.fr', idOf('F'.repeat(43)), undefined, { invite: code })
    const again = openLedgerOn({ initial: await ledger.snapshot() })
    expect((await again.referral('p@ex.fr')).code).toBe(code)
    expect((await again.login('x@ex.fr', idOf('X'.repeat(43)), undefined, { invite: code, device: 'appareil' })).referral).toBe('soi')
    const f = again.session(idOf('F'.repeat(43)))!
    await again.grant(f.wallet, 1000, 'cs_1', 'pi_1')
    expect(again.view(f.wallet).credits).toBe(1200)
  })

  test('une écriture qui échoue pendant la récompense remet tout comme avant, et l’achat repassera', async () => {
    let fail = false
    const ledger = openLedgerOn({ write: async () => { if (fail) throw new Error('disque plein') } })
    const p = await ledger.login('p@ex.fr', idOf('P'.repeat(43)))
    const { code } = await ledger.referral('p@ex.fr')
    const f = await ledger.login('f@ex.fr', idOf('F'.repeat(43)), undefined, { invite: code })
    fail = true
    await expect(ledger.grant(f.wallet, 1000, 'cs_1', 'pi_1')).rejects.toThrow('disque plein')
    expect(ledger.view(f.wallet).credits).toBe(0)
    expect(ledger.view(p.wallet).credits).toBe(0)
    expect((await ledger.referral('p@ex.fr')).rewards[0]!.state).toBe('pending')
    fail = false
    expect(await ledger.grant(f.wallet, 1000, 'cs_1', 'pi_1')).toBe(true)
    expect(ledger.view(p.wallet).credits).toBe(500)
    fail = true
    await expect(ledger.revoke('pi_1')).rejects.toThrow('disque plein')
    expect(ledger.view(p.wallet).credits).toBe(500)
    expect(ledger.view(f.wallet).credits).toBe(1200)
    fail = false
    await ledger.revoke('pi_1')
    expect(ledger.view(p.wallet).credits).toBe(0)
    expect(ledger.view(f.wallet).credits).toBe(0)
  })
})
