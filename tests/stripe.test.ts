import Stripe from 'stripe'
import { describe, expect, test } from 'vitest'
import { packOf } from '../src/core/credits'
import { stripeGateway } from '../server/stripe'

const SECRET = 'whsec_test_secret_for_unit_tests'
const KEY = 'sk_test_unit'
const WALLET = 'f'.repeat(64)

interface Call {
  url: string
  method: string
  form: URLSearchParams
}

/** Une fausse couche réseau : rien ne sort de la machine, on lit ce que le SDK aurait envoyé. */
function network(reply: (call: Call) => { status?: number; body: unknown }) {
  const calls: Call[] = []
  const fetch = async (input: string | URL | Request, init?: RequestInit) => {
    const call: Call = { url: String(input), method: init?.method ?? 'GET', form: new URLSearchParams(typeof init?.body === 'string' ? init.body : '') }
    calls.push(call)
    const { status = 200, body } = reply(call)
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
  }
  return { calls, fetch: fetch as typeof globalThis.fetch }
}

const gateway = (fetch?: typeof globalThis.fetch, webhookSecret: string | null = SECRET, secretKey = KEY) => stripeGateway({ secretKey, webhookSecret: webhookSecret ?? undefined, ...(fetch ? { fetch } : {}) })

const signed = (event: object, secret = SECRET) => {
  const payload = JSON.stringify(event)
  return { payload, header: Stripe.webhooks.generateTestHeaderString({ payload, secret }) }
}

const sessionObject = (over: object = {}) => ({
  id: 'cs_test_abc',
  object: 'checkout.session',
  payment_status: 'paid',
  currency: 'eur',
  amount_total: 299,
  livemode: false,
  client_reference_id: WALLET,
  payment_intent: 'pi_123',
  metadata: { wallet: WALLET, pack: 'c1000' },
  ...over,
})

describe('passerelle Stripe : mode et configuration', () => {
  test('une clé de test donne le mode test, une clé réelle ou restreinte réelle le mode réel', () => {
    expect(gateway(undefined, SECRET, 'sk_test_x').mode).toBe('test')
    expect(gateway(undefined, SECRET, 'rk_test_x').mode).toBe('test')
    expect(gateway(undefined, SECRET, 'sk_live_x').mode).toBe('live')
    expect(gateway(undefined, SECRET, 'rk_live_x').mode).toBe('live')
  })

  test('sait si le secret du webhook est donné', () => {
    expect(gateway().webhook).toBe(true)
    expect(gateway(undefined, null).webhook).toBe(false)
  })
})

describe('passerelle Stripe : webhooks', () => {
  test('un paiement terminé devient un achat payé', async () => {
    const { payload, header } = signed({ id: 'evt_1', object: 'event', type: 'checkout.session.completed', data: { object: sessionObject() } })
    expect(await gateway().verify(payload, header)).toEqual({
      kind: 'paid',
      session: { id: 'cs_test_abc', wallet: WALLET, pack: 'c1000', paid: true, currency: 'eur', amount: 299, live: false, reference: WALLET, paymentIntent: 'pi_123' },
    })
  })

  test('un paiement différé réussi devient lui aussi un achat payé', async () => {
    const { payload, header } = signed({ id: 'evt_2', object: 'event', type: 'checkout.session.async_payment_succeeded', data: { object: sessionObject() } })
    expect((await gateway().verify(payload, header)).kind).toBe('paid')
  })

  test('un paiement pas encore encaissé reste marqué non payé', async () => {
    const { payload, header } = signed({ id: 'evt_3', object: 'event', type: 'checkout.session.completed', data: { object: sessionObject({ payment_status: 'unpaid' }) } })
    expect(await gateway().verify(payload, header)).toMatchObject({ kind: 'paid', session: { paid: false } })
  })

  test('un achat sans nos informations ne casse rien', async () => {
    const { payload, header } = signed({ id: 'evt_4', object: 'event', type: 'checkout.session.completed', data: { object: sessionObject({ metadata: {} }) } })
    expect(await gateway().verify(payload, header)).toMatchObject({ kind: 'paid', session: { wallet: '', pack: '' } })
  })

  test('un remboursement complet est reconnu, un remboursement partiel ne l’est pas', async () => {
    const full = signed({ id: 'evt_5', object: 'event', type: 'charge.refunded', data: { object: { id: 'ch_1', object: 'charge', refunded: true, payment_intent: 'pi_123' } } })
    expect(await gateway().verify(full.payload, full.header)).toEqual({ kind: 'refunded', paymentIntent: 'pi_123' })
    const part = signed({ id: 'evt_6', object: 'event', type: 'charge.refunded', data: { object: { id: 'ch_1', object: 'charge', refunded: false, payment_intent: 'pi_123' } } })
    expect(await gateway().verify(part.payload, part.header)).toEqual({ kind: 'other' })
  })

  test('une contestation de paiement reprend les crédits comme un remboursement', async () => {
    const { payload, header } = signed({ id: 'evt_10', object: 'event', type: 'charge.dispute.created', data: { object: { id: 'dp_1', object: 'dispute', payment_intent: 'pi_123' } } })
    expect(await gateway().verify(payload, header)).toEqual({ kind: 'refunded', paymentIntent: 'pi_123' })
  })

  test('un autre type d’événement est ignoré', async () => {
    const { payload, header } = signed({ id: 'evt_7', object: 'event', type: 'customer.created', data: { object: { id: 'cus_1', object: 'customer' } } })
    expect(await gateway().verify(payload, header)).toEqual({ kind: 'other' })
  })

  test('une signature faite avec un autre secret, une absence de signature ou un corps modifié sont refusés', async () => {
    const event = { id: 'evt_8', object: 'event', type: 'checkout.session.completed', data: { object: sessionObject() } }
    const wrong = signed(event, 'whsec_autre')
    await expect(gateway().verify(wrong.payload, wrong.header)).rejects.toThrow()
    const { payload, header } = signed(event)
    await expect(gateway().verify(payload, undefined)).rejects.toThrow()
    await expect(gateway().verify(payload.replace('"eur"', '"usd"'), header)).rejects.toThrow()
  })

  test('sans secret de webhook, rien n’est accepté', async () => {
    const { payload, header } = signed({ id: 'evt_9', object: 'event', type: 'customer.created', data: { object: {} } })
    await expect(gateway(undefined, null).verify(payload, header)).rejects.toThrow()
  })
})

describe('passerelle Stripe : page de paiement', () => {
  const order = { pack: packOf('c5000')!, wallet: WALLET, success: 'https://etabli.test/?achat=ok&session_id={CHECKOUT_SESSION_ID}', cancel: 'https://etabli.test/?achat=annule' }

  test('demande une page de paiement unique, en euros, au prix du paquet, avec l’identité du portefeuille', async () => {
    const net = network(() => ({ body: { id: 'cs_test_new', object: 'checkout.session', url: 'https://checkout.stripe.com/c/pay/cs_test_new' } }))
    const made = await gateway(net.fetch).createCheckout(order)
    expect(made).toEqual({ id: 'cs_test_new', url: 'https://checkout.stripe.com/c/pay/cs_test_new' })
    expect(net.calls).toHaveLength(1)
    const { url, method, form } = net.calls[0]!
    expect(method).toBe('POST')
    expect(url).toContain('/v1/checkout/sessions')
    expect(form.get('mode')).toBe('payment')
    expect(form.get('locale')).toBe('fr')
    // Le compte Stripe peut porter le nom d'un autre projet : la page de paiement doit dire Établi.
    expect(form.get('branding_settings[display_name]')).toBe('Établi')
    expect(form.get('line_items[0][quantity]')).toBe('1')
    expect(form.get('line_items[0][price_data][currency]')).toBe('eur')
    expect(form.get('line_items[0][price_data][unit_amount]')).toBe('700')
    expect(form.get('line_items[0][price_data][product_data][name]')).toMatch(/5.000 crédits/)
    expect(form.get('metadata[wallet]')).toBe(WALLET)
    expect(form.get('metadata[pack]')).toBe('c5000')
    expect(form.get('payment_intent_data[metadata][wallet]')).toBe(WALLET)
    expect(form.get('client_reference_id')).toBe(WALLET)
    expect(form.get('success_url')).toBe(order.success)
    expect(form.get('cancel_url')).toBe(order.cancel)
  })

  test('une réponse sans adresse de paiement est une erreur', async () => {
    const net = network(() => ({ body: { id: 'cs_test_new', object: 'checkout.session', url: null } }))
    await expect(gateway(net.fetch).createCheckout(order)).rejects.toThrow()
  })

  test('retrouve un achat payé', async () => {
    const net = network(() => ({ body: sessionObject() }))
    expect(await gateway(net.fetch).retrieve('cs_test_abc')).toEqual({ id: 'cs_test_abc', wallet: WALLET, pack: 'c1000', paid: true, currency: 'eur', amount: 299, live: false, reference: WALLET, paymentIntent: 'pi_123' })
    expect(net.calls[0]!.url).toContain('/v1/checkout/sessions/cs_test_abc')
  })

  test('un achat qui n’existe pas chez Stripe donne `undefined`', async () => {
    const net = network(() => ({ status: 404, body: { error: { type: 'invalid_request_error', code: 'resource_missing', message: 'No such checkout.session' } } }))
    expect(await gateway(net.fetch).retrieve('cs_test_nope')).toBeUndefined()
  })

  test('une autre panne de Stripe remonte en erreur', async () => {
    const net = network(() => ({ status: 401, body: { error: { type: 'invalid_request_error', message: 'Invalid API Key provided' } } }))
    await expect(gateway(net.fetch).retrieve('cs_test_abc')).rejects.toThrow()
  })
})
