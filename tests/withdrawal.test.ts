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
  const post = (body: unknown) => payments.routes.request('/api/withdraw', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  return { sent, post, payments }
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

  it.each(['Clique sur https://piege.example', 'va sur www.piege.example'])('n’envoie pas de lien à une adresse choisie par le visiteur : %s', async (text) => {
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
    expect(sent.map((m) => m.to)).toEqual(['vendeur@ex.fr'])
  })

  it('limite les envois et indique alors à qui écrire', async () => {
    const { sent, post } = setup({ daily: 1 })
    expect((await post(good)).status).toBe(200)
    const res = await post(good)
    expect(res.status).toBe(429)
    expect(((await res.json()) as { error: string }).error).toContain('vendeur@ex.fr')
    expect(sent).toHaveLength(2)
  })

  it('n’existe pas sans adresse de vendeur', async () => {
    const { post } = setup({ contact: '' })
    expect((await post(good)).status).toBe(404)
  })
})
