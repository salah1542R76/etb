import { describe, expect, it } from 'vitest'
import { createGuard } from '../server/guard'
import { openLedger } from '../server/ledger'
import type { Mail } from '../server/mail'
import { createPayments, type Gateway } from '../server/payments'

const gateway: Gateway = {
  mode: 'test',
  webhook: true,
  createCheckout: async () => ({ id: 'cs_test_1', url: 'https://checkout.stripe.com/x' }),
  retrieve: async () => undefined,
  verify: async () => ({ kind: 'other' }),
}
const guard = (daily = 100) => createGuard({ perIp: 100, windowMs: 3600_000, daily })
/** 26 novembre 2026 à 18:05:09 à Paris. */
const NOW = Date.UTC(2026, 10, 26, 17, 5, 9)

function setup({ contact = 'vendeur@ex.fr', fail = (_mail: Mail): boolean => false, daily = 100 } = {}) {
  const sent: Mail[] = []
  const mailer = {
    send: async (mail: Mail) => {
      if (fail(mail)) throw new Error('refusé')
      sent.push(mail)
    },
  }
  const payments = createPayments({ gateway, ledger: openLedger(), guard: guard(), mailer, contact: contact || undefined, withdrawGuard: guard(daily), now: () => NOW })
  const post = (body: unknown, type = 'application/json') => payments.routes.request('/api/withdraw', { method: 'POST', headers: { 'content-type': type }, body: JSON.stringify(body) })
  const wallet = async () => (await (await payments.routes.request('/api/wallet')).json()) as { withdraw?: boolean }
  return { sent, post, wallet }
}

const good = { name: 'Camille Martin', purchase: '1 000 crédits achetés le 25 novembre, 2,99 €', email: 'camille@ex.fr' }

describe('renoncer au contrat', () => {
  it('envoie la déclaration au vendeur puis un accusé de réception daté au client', async () => {
    const { sent, post } = setup()
    const res = await post(good)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ received: true, receiptSent: true, at: '26 novembre 2026 à 18:05:09 (heure de Paris)' })
    expect(sent.map((m) => m.to)).toEqual(['vendeur@ex.fr', 'camille@ex.fr'])
    for (const mail of sent) {
      for (const part of [good.name, good.purchase, good.email, '26 novembre 2026 à 18:05:09']) expect(mail.text).toContain(part)
    }
  })

  it.each([
    ['sans nom', { ...good, name: ' ' }],
    ['sans achat', { ...good, purchase: '' }],
    ['avec une adresse mal formée', { ...good, email: 'Camille <camille@ex.fr>' }],
    ['avec un texte démesuré', { ...good, purchase: 'a'.repeat(501) }],
  ])('refuse une demande %s sans rien envoyer', async (_label, body) => {
    const { sent, post } = setup()
    expect((await post(body)).status).toBe(400)
    expect(sent).toEqual([])
  })

  it.each(['Clique sur https://piege.example', 'va sur www.piege.example', 'vérifie sur etabli-secure.com/connexion', 'écris à voleur@piege.example'])('n’envoie pas de lien à une adresse choisie par le visiteur : %s', async (text) => {
    const { sent, post } = setup()
    expect((await post({ ...good, purchase: text })).status).toBe(400)
    expect((await post({ ...good, name: text })).status).toBe(400)
    expect(sent).toEqual([])
  })

  it('n’accepte pas de saut de ligne qui imiterait un autre message', async () => {
    const { sent, post } = setup()
    await post({ ...good, name: 'Camille\n\nÉtabli : ton compte est bloqué' })
    expect(sent[1]!.text).toContain('Camille Établi : ton compte est bloqué')
  })

  it('si la déclaration ne peut pas arriver au vendeur, le dit et n’accuse pas réception', async () => {
    const { sent, post } = setup({ fail: (m) => m.to === 'vendeur@ex.fr' })
    const res = await post(good)
    expect(res.status).toBe(502)
    expect(((await res.json()) as { error: string }).error).toContain('vendeur@ex.fr')
    expect(sent).toEqual([])
  })

  it('si seul l’accusé échoue, la demande reste reçue et le client en est prévenu', async () => {
    const { sent, post } = setup({ fail: (m) => m.to === good.email })
    const res = await post(good)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ received: true, receiptSent: false })
    // Le vendeur apprend qu’il doit encore envoyer l’accusé lui-même.
    expect(sent.map((m) => m.to)).toEqual(['vendeur@ex.fr', 'vendeur@ex.fr'])
    expect(sent[1]!.subject).toContain('Accusé non envoyé')
    expect(sent[1]!.text).toContain(good.email)
  })

  it('limite les envois et indique alors à qui écrire', async () => {
    const { sent, post } = setup({ daily: 1 })
    expect((await post(good)).status).toBe(200)
    const res = await post(good)
    expect(res.status).toBe(429)
    const { error } = (await res.json()) as { error: string }
    expect(error).toContain('n’a PAS été envoyée')
    expect(error).toContain('vendeur@ex.fr')
    expect(sent).toHaveLength(2)
  })

  it('accepte les noms et les montants ordinaires', async () => {
    const { post } = setup()
    expect((await post({ ...good, name: 'J.Dupont', purchase: '2000 crédits, 5.00 €, le 25.11.2026' })).status).toBe(200)
  })

  it('refuse une faute de frappe évidente dans l’adresse de l’accusé et propose la bonne', async () => {
    const { sent, post } = setup()
    const res = await post({ ...good, email: 'camille@gamil.com' })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: string }).error).toContain('camille@gmail.com')
    expect(sent).toEqual([])
  })

  it('refuse un envoi qu’une page d’un autre site pourrait déclencher en silence', async () => {
    const { sent, post } = setup()
    expect((await post(good, 'text/plain')).status).toBe(415)
    expect(sent).toEqual([])
  })

  it('n’annonce la fonction au site que si elle marche', async () => {
    expect((await setup().wallet()).withdraw).toBe(true)
    expect((await setup({ contact: '' }).wallet()).withdraw).toBeUndefined()
  })

  it('n’existe pas sans adresse de vendeur', async () => {
    const { post } = setup({ contact: '' })
    expect((await post(good)).status).toBe(404)
  })
})
