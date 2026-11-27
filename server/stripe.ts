import Stripe from 'stripe'
import { creditsText } from '../src/core/credits'
import type { Gateway, PaidSession, StripeEvent } from './payments'
import { message } from './messages'

export interface StripeOptions {
  /** `sk_test_…` ou `sk_live_…` (ou une clé restreinte `rk_…`). Jamais envoyée au navigateur. */
  secretKey: string
  /** Secret de signature du webhook, `whsec_…`. Sans lui, le webhook est refusé et le retour de page suffit. */
  webhookSecret?: string | undefined
  /** Couche réseau de remplacement, pour les tests. */
  fetch?: typeof globalThis.fetch
}

/** Le seul fichier qui parle au SDK Stripe. */
export function stripeGateway({ secretKey, webhookSecret, fetch }: StripeOptions): Gateway {
  const stripe = new Stripe(secretKey, {
    maxNetworkRetries: 2,
    timeout: 15_000,
    appInfo: { name: 'Etabli' },
    ...(fetch ? { httpClient: Stripe.createFetchHttpClient(fetch) } : {}),
  })

  const simplify = (s: Stripe.Checkout.Session): PaidSession => ({
    id: s.id,
    wallet: s.metadata?.wallet ?? '',
    pack: s.metadata?.pack ?? '',
    paid: s.payment_status === 'paid',
    currency: s.currency ?? '',
    amount: s.amount_total ?? 0,
    live: s.livemode,
    reference: s.client_reference_id ?? '',
    paymentIntent: typeof s.payment_intent === 'string' ? s.payment_intent : (s.payment_intent?.id ?? undefined),
  })

  return {
    mode: /^(sk|rk)_live_/.test(secretKey) ? 'live' : 'test',
    webhook: !!webhookSecret,

    async createCheckout({ pack, wallet, success, cancel, lang = 'fr' }) {
      const made = await stripe.checkout.sessions.create({
        mode: 'payment',
        locale: lang,
        // Le compte Stripe sert aussi à un autre site : sans cela, la page de paiement porterait son nom.
        branding_settings: { display_name: 'Établi' },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: 'eur',
              unit_amount: pack.cents,
              product_data: { name: message(lang, 'packName', { credits: creditsText(pack.credits, lang) }), description: message(lang, 'packText') },
            },
          },
        ],
        client_reference_id: wallet,
        metadata: { wallet, pack: pack.id },
        payment_intent_data: { metadata: { wallet, pack: pack.id } },
        success_url: success,
        cancel_url: cancel,
      })
      if (!made.url) throw new Error('Stripe n’a pas donné d’adresse de paiement')
      return { id: made.id, url: made.url }
    },

    async retrieve(id) {
      try {
        return simplify(await stripe.checkout.sessions.retrieve(id))
      } catch (error) {
        if (error instanceof Stripe.errors.StripeInvalidRequestError && error.code === 'resource_missing') return undefined
        throw error
      }
    },

    async verify(raw, signature): Promise<StripeEvent> {
      if (!webhookSecret || !signature) throw new Error('Webhook non signé ou secret absent')
      const event = await stripe.webhooks.constructEventAsync(raw, signature, webhookSecret)
      switch (event.type) {
        case 'checkout.session.completed':
        case 'checkout.session.async_payment_succeeded':
          return { kind: 'paid', session: simplify(event.data.object) }
        case 'charge.refunded': {
          const charge = event.data.object
          const intent = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent?.id
          return charge.refunded && intent ? { kind: 'refunded', paymentIntent: intent } : { kind: 'other' }
        }
        case 'charge.dispute.created': {
          // Une contestation de paiement : on reprend les crédits comme pour un remboursement.
          const dispute = event.data.object
          const intent = typeof dispute.payment_intent === 'string' ? dispute.payment_intent : dispute.payment_intent?.id
          return intent ? { kind: 'refunded', paymentIntent: intent } : { kind: 'other' }
        }
        default:
          return { kind: 'other' }
      }
    },
  }
}
