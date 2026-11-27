import { createApi } from './api'
import { claudeFromEnv } from './claude'
import type { AiBinding } from './freeai'
import { createGuard, type Guard, type GuardOptions } from './guard'
import type { Ledger } from './ledger-core'
import { resendMailer, type Mailer } from './mail'
import { createPayments, type Payments } from './payments'
import { amazonPrices } from './prices/amazon'
import { claudePrices } from './prices/claude'
import type { PriceProvider } from './prices/registry'
import { stripeGateway } from './stripe'

/** Les réglages du site : `process.env` sur Node, les variables et secrets du Worker sur Cloudflare. */
export type Env = Record<string, string | undefined>

/** Fabrique les plafonds d'appels. Cloudflare en donne qui gardent le compteur du jour d'un réveil à l'autre. */
export type GuardMaker = (name: 'ai' | 'pay' | 'mail' | 'withdraw', options: GuardOptions) => Guard

/** Les codes de connexion partent par Resend quand sa clé est donnée ; sans elle, pas de connexion. */
function mailerFrom(env: Env): Mailer | undefined {
  const apiKey = env.RESEND_API_KEY?.trim()
  if (!apiKey) return undefined
  return resendMailer({ apiKey, from: env.MAIL_FROM?.trim() || 'Établi <onboarding@resend.dev>' })
}

/**
 * Nom du registre des crédits selon le mode Stripe. Test et réel ont chacun le leur : des crédits obtenus avec la
 * fausse carte ne valent rien en réel. Le mode test garde le nom d'origine.
 */
export const ledgerName = (env: Env): 'ledger' | 'ledger-live' => (/^(sk|rk)_live_/.test(env.STRIPE_SECRET_KEY?.trim() ?? '') ? 'ledger-live' : 'ledger')

const number = (raw: string | undefined, fallback: number) => {
  const n = Number(raw)
  return raw?.trim() && Number.isFinite(n) && n >= 0 ? n : fallback
}

/**
 * Le paiement n'existe que si `STRIPE_SECRET_KEY` est donnée : sans elle, le site reste entièrement ouvert.
 * Les erreurs de réglage font échouer le démarrage, pas le premier client.
 * `openLedger` n'est appelé qu'une fois les réglages validés : c'est lui qui sait où vivent les crédits.
 */
export function paymentsFrom(env: Env, openLedger: () => Ledger, warn: (message: string) => void = console.warn, makeGuard: GuardMaker = (_name, options) => createGuard(options)): Payments | undefined {
  const secretKey = env.STRIPE_SECRET_KEY?.trim()
  if (!secretKey) return undefined
  if (/^pk_/.test(secretKey)) throw new Error('STRIPE_SECRET_KEY contient une clé publique (pk_…). Il faut la clé secrète (sk_…) ou une clé restreinte (rk_…).')
  if (!/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(secretKey)) throw new Error('STRIPE_SECRET_KEY ne ressemble pas à une clé Stripe (sk_test_…, sk_live_… ou rk_…).')

  const webhookSecret = env.STRIPE_WEBHOOK_SECRET?.trim() || undefined
  const publicUrl = env.PUBLIC_URL?.trim() || undefined
  const live = /_live_/.test(secretKey)
  // En mode réel, un client qui a payé doit toujours être crédité, même s'il ferme l'onglet : le webhook n'est pas facultatif.
  if (live && !webhookSecret) throw new Error('STRIPE_WEBHOOK_SECRET est obligatoire avec une clé réelle (sk_live_…) : sans lui, un client qui ferme la page après avoir payé ne reçoit pas ses crédits. Voir LISEZMOI.md.')
  if (live && !publicUrl) throw new Error('PUBLIC_URL est obligatoire avec une clé réelle : donne l’adresse du site (https://…) pour que Stripe y ramène les clients.')
  // Vendre en réel sans la fonction « Renoncer au contrat » est interdit (L221-21).
  if (live && !env.RESEND_API_KEY?.trim()) throw new Error('RESEND_API_KEY est obligatoire avec une clé réelle : l’accusé de réception d’une rétractation part par e-mail.')
  if (live && !env.CONTACT_EMAIL?.trim()) throw new Error('CONTACT_EMAIL est obligatoire avec une clé réelle : les demandes de rétractation arrivent à cette adresse.')
  if (!webhookSecret) warn('[paiement] STRIPE_WEBHOOK_SECRET manque : un achat n’est crédité que si le client revient sur le site après avoir payé. Crée le webhook (voir LISEZMOI.md).')

  return createPayments({
    gateway: stripeGateway({ secretKey, webhookSecret }),
    ledger: openLedger(),
    guard: makeGuard('pay', { perIp: number(env.PAY_CALLS_PER_VISITOR_HOUR, 30), windowMs: 3600_000, daily: number(env.PAY_CALLS_PER_DAY, 20_000) }),
    publicUrl,
    mailer: mailerFrom(env),
    admins: (env.ADMIN_EMAILS ?? '').split(','),
    // L'offre gratuite de Resend envoie 100 e-mails par jour : 70 codes, et 15 rétractations de 2 e-mails.
    mailGuard: makeGuard('mail', { perIp: number(env.MAIL_PER_VISITOR_HOUR, 5), windowMs: 3600_000, daily: number(env.MAIL_PER_DAY, 70) }),
    // Adresse publique : les visiteurs la voient. Jamais d'adresse admin par défaut.
    contact: env.CONTACT_EMAIL?.trim() || undefined,
    withdrawGuard: makeGuard('withdraw', { perIp: 3, windowMs: 3600_000, daily: 15 }),
  })
}

/**
 * Sources des prix du jour, chacune seulement si ses clés sont là. Workers AI n'en fait pas partie : il ne navigue pas,
 * il ne pourrait qu'inventer un prix.
 */
export const priceProvidersFrom = (env: Env, client: ReturnType<typeof claudeFromEnv>, warn: (message: string) => void = console.warn): PriceProvider[] =>
  [client && claudePrices(client), amazonPrices(env, warn)].filter((p): p is PriceProvider => !!p)

export const apiFrom = (env: Env, payments: Payments | undefined, makeGuard: GuardMaker = (_name, options) => createGuard(options), ai?: AiBinding, client = claudeFromEnv()) =>
  createApi({
    client,
    ai,
    payments,
    prices: priceProvidersFrom(env, client),
    guard: makeGuard('ai', {
      perIp: number(env.AI_CALLS_PER_VISITOR_HOUR, 25),
      windowMs: 3600_000,
      daily: number(env.AI_CALLS_PER_DAY, 200),
    }),
  })
