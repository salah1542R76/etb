import { createHash } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { ASSEMBLY_PRICE, SECTIONS, creditsText, fingerprint, keyOf, packOf, type Pack, type Section } from '../src/core/credits'
import { decodeState } from '../src/core/share'
import { createAuth } from './auth'
import { createGuard, visitor, type Guard } from './guard'
import { isHttps } from './headers'
import type { Ledger } from './ledger'
import type { Mailer } from './mail'
import { createReferral } from './referral'
import { createWithdrawal } from './withdrawal'

/** Un achat de crédits vu par Stripe, réduit à ce dont on a besoin. */
export interface PaidSession {
  id: string
  /** Identifiant du portefeuille, posé par nous à la création de l'achat. */
  wallet: string
  pack: string
  paid: boolean
  currency: string
  /** Montant payé, en centimes. */
  amount: number
  /** Paiement fait en mode réel ? */
  live: boolean
  /** `client_reference_id` posé à la création : doit être le portefeuille. */
  reference: string
  paymentIntent?: string | undefined
}

export type StripeEvent = { kind: 'paid'; session: PaidSession } | { kind: 'refunded'; paymentIntent: string } | { kind: 'other' }

/** Tout ce que le site demande à Stripe. Le vrai se trouve dans `stripe.ts`, les tests en glissent un faux. */
export interface Gateway {
  mode: 'test' | 'live'
  /** Le secret de signature des webhooks est-il donné ? */
  webhook: boolean
  createCheckout(order: { pack: Pack; wallet: string; success: string; cancel: string }): Promise<{ id: string; url: string }>
  retrieve(sessionId: string): Promise<PaidSession | undefined>
  /** Lit un webhook en vérifiant sa signature. Lève une erreur si elle ne correspond pas. */
  verify(raw: string, signature: string | undefined): Promise<StripeEvent>
}

export interface PaymentsOptions {
  gateway: Gateway
  ledger: Ledger
  /** Plafond des appels qui parlent à Stripe. */
  guard: Guard
  /** Adresse du site, par exemple https://etabli.example. À défaut, celle de la requête. */
  publicUrl?: string | undefined
  /** Envoi des codes de connexion. Absent : pas de connexion, chaque appareil garde son portefeuille. */
  mailer?: Mailer | undefined
  /** E-mails qui débloquent tout sans dépenser de crédits (pour tester). */
  admins?: readonly string[]
  /** Plafond d'envois de codes de connexion. */
  mailGuard?: Guard
  /** Adresse du vendeur. Avec l'envoi d'e-mails, elle ouvre la fonction « Renoncer au contrat ». */
  contact?: string | undefined
  /** Plafond des demandes de rétractation. */
  withdrawGuard?: Guard
  now?: () => number
}

export interface Payments {
  mode: 'test' | 'live'
  routes: Hono
  /** Les sections payées par ce portefeuille pour la config décrite par `state` (adresse de partage). */
  unlocked(token: string | undefined, state: string): Record<Section, boolean>
}

const TOKEN = /^[A-Za-z0-9_-]{32,64}$/
const PRINT = z.string().regex(/^[a-z0-9]{6,16}$/)

const CheckoutBody = z.object({ pack: z.string(), back: z.string().optional() })
const ConfirmBody = z.object({ session: z.string().regex(/^cs_(test|live)_[A-Za-z0-9]{1,200}$/) })
// Montage en 3D : identifiant de lancement tiré par le navigateur, empreinte `pc` de la config montée.
const AssemblyBody = z.object({ launchId: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/), print: PRINT })
const UnlockBody = z.object({ keys: z.strictObject({ pc: PRINT.optional(), peripheriques: PRINT.optional(), confort: PRINT.optional() }) })

/** Identifiant du portefeuille : l'empreinte du jeton, que le serveur est seul à pouvoir relier au jeton. */
export const walletId = (token: string): string => createHash('sha256').update(token).digest('hex')

/** La config de la personne qu'on remet dans l'adresse de retour : une chaîne de requête, rien d'autre. */
function cleanBack(raw: string | undefined): string {
  if (!raw || raw.length > 1500 || !/^[A-Za-z0-9_.*~%+=&,:-]*$/.test(raw)) return ''
  const query = new URLSearchParams(raw)
  query.delete('achat')
  query.delete('session_id')
  return query.toString()
}

export function createPayments({ gateway, ledger, guard, publicUrl, mailer, admins = [], mailGuard, contact, withdrawGuard, now = Date.now }: PaymentsOptions): Payments {
  const routes = new Hono()
  const adminSet = new Set(admins.map((e) => e.trim().toLowerCase()).filter(Boolean))

  const tokenOf = (c: Context) => {
    const token = c.req.header('x-wallet')
    return token && TOKEN.test(token) ? token : undefined
  }

  /** Le portefeuille d'un jeton : celui du compte s'il ouvre une session, sinon celui de l'appareil. */
  const identify = (token: string | undefined) => {
    if (!token || !TOKEN.test(token)) return { wallet: '', email: undefined, admin: false }
    const id = walletId(token)
    const session = ledger.session(id)
    return { wallet: session?.wallet ?? id, email: session?.email, admin: !!session && adminSet.has(session.email) }
  }

  const describe = (token: string | undefined) => {
    const who = identify(token)
    return { payments: gateway.mode, ...ledger.view(who.wallet), ...(who.email ? { email: who.email } : {}), ...(who.admin ? { admin: true } : {}), ...(mailer ? { login: true } : {}), ...(mailer && contact ? { withdraw: true } : {}) }
  }

  if (mailer) routes.route('/', createAuth({ ledger, mailer, guard: mailGuard ?? createGuard({ perIp: 5, windowMs: 3600_000, daily: 90 }), tokenOf, describe, now }))
  if (mailer && contact) routes.route('/', createWithdrawal({ mailer, contact, guard: withdrawGuard ?? createGuard({ perIp: 3, windowMs: 3600_000, daily: 15 }), now }))

  const base = (c: Context) => {
    if (publicUrl) return publicUrl.replace(/\/+$/, '')
    const proto = isHttps(c) ? 'https' : 'http'
    const host = c.req.header('host') ?? new URL(c.req.url).host
    return `${proto}://${/^[A-Za-z0-9.:[\]-]+$/.test(host) ? host : 'localhost'}`
  }

  // --- Parrainage : il faut des comptes, donc la connexion par e-mail. Les récompenses passent par ledger.grant. ---
  if (mailer) routes.route('/', createReferral({ ledger, tokenOf, site: base }))

  const slow = (c: Context) => {
    const verdict = guard.take(visitor(c))
    if (verdict.ok) return undefined
    c.header('retry-after', String(verdict.retryAfter))
    return c.json({ error: 'Trop de demandes de paiement d’affilée. Réessaie dans quelques minutes.' }, 429)
  }

  /** Les erreurs de disque ou de Stripe ne doivent jamais sortir en détail. */
  const safely = (name: string, handler: (c: Context) => Promise<Response>) => async (c: Context) => {
    try {
      return await handler(c)
    } catch (error) {
      console.error(`[paiement:${name}]`, error instanceof Error ? `${error.name}: ${error.message}` : error)
      return c.json({ error: 'Le paiement ne répond pas pour le moment. Réessaie dans un instant.' }, 502)
    }
  }

  /** Pourquoi un achat payé ne peut pas être crédité, ou `undefined` s'il est en règle. */
  function problem(session: PaidSession): string | undefined {
    const pack = packOf(session.pack)
    if (!pack) return `paquet inconnu (${session.pack || 'vide'})`
    if (session.currency !== 'eur') return `monnaie ${session.currency}`
    if (!/^[0-9a-f]{64}$/.test(session.wallet)) return 'portefeuille absent des métadonnées'
    // Un achat d'un autre mode Stripe, au mauvais prix ou fait ailleurs avec nos métadonnées ne donne rien.
    if (session.amount !== pack.cents) return `montant ${session.amount} au lieu de ${pack.cents}`
    if (session.live !== (gateway.mode === 'live')) return 'mode Stripe différent de celui du serveur'
    if (session.reference !== session.wallet) return 'référence différente du portefeuille'
    return undefined
  }

  /**
   * Ajoute les crédits d'un achat payé. `credited` : ce qui a été ajouté, zéro si déjà compté.
   * `rejected` : un achat payé qu'on n'a pas pu créditer, signalé dans les journaux avec sa raison pour que ce ne soit jamais silencieux.
   */
  async function credit(session: PaidSession): Promise<{ credited: number; rejected: boolean }> {
    if (!session.paid) return { credited: 0, rejected: false }
    const why = problem(session)
    if (why) {
      console.error(`[paiement] achat payé non crédité, à regarder dans Stripe : ${session.id} (${why})`)
      return { credited: 0, rejected: true }
    }
    const pack = packOf(session.pack)!
    return { credited: (await ledger.grant(session.wallet, pack.credits, session.id, session.paymentIntent)) ? pack.credits : 0, rejected: false }
  }

  routes.get('/api/wallet', (c) => c.json(describe(tokenOf(c))))

  routes.post(
    '/api/checkout',
    safely('achat', async (c) => {
      const token = tokenOf(c)
      if (!token) return c.json({ error: 'Portefeuille manquant. Recharge la page.' }, 401)
      const body = CheckoutBody.safeParse(await c.req.json().catch(() => null))
      const pack = body.success ? packOf(body.data.pack) : undefined
      if (!body.success || !pack) return c.json({ error: 'Paquet de crédits inconnu.' }, 400)
      const refused = slow(c)
      if (refused) return refused
      const back = cleanBack(body.data.back)
      const site = base(c)
      const here = back ? `${site}/?${back}&` : `${site}/?`
      try {
        const made = await gateway.createCheckout({
          pack,
          wallet: identify(token).wallet,
          success: `${here}achat=ok&session_id={CHECKOUT_SESSION_ID}`,
          cancel: `${here}achat=annule`,
        })
        return c.json({ url: made.url })
      } catch (error) {
        console.error('[paiement:achat]', error instanceof Error ? `${error.name}: ${error.message}` : error)
        return c.json({ error: 'Le paiement ne répond pas pour le moment. Réessaie dans un instant.' }, 502)
      }
    }),
  )

  routes.post(
    '/api/credits/confirm',
    safely('retour', async (c) => {
      const body = ConfirmBody.safeParse(await c.req.json().catch(() => null))
      if (!body.success) return c.json({ error: 'Achat inconnu.' }, 400)
      const refused = slow(c)
      if (refused) return refused
      const session = await gateway.retrieve(body.data.session)
      if (!session) return c.json({ error: 'Achat introuvable.' }, 404)
      const { credited, rejected } = await credit(session)
      const token = tokenOf(c)
      // Le « merci » ne s'adresse qu'au propriétaire de l'achat : un lien de retour ouvert ailleurs crédite le bon portefeuille sans rien promettre à celui-ci.
      const own = !!token && identify(token).wallet === session.wallet
      return c.json({ credited: own ? credited : 0, pending: !session.paid, rejected, ...ledger.view(identify(token).wallet) })
    }),
  )

  routes.post(
    '/api/wallet/unlock',
    safely('déblocage', async (c) => {
      const token = tokenOf(c)
      if (!token) return c.json({ error: 'Portefeuille manquant. Recharge la page.' }, 401)
      const body = UnlockBody.safeParse(await c.req.json().catch(() => null))
      if (!body.success) return c.json({ error: 'Demande de déblocage invalide.' }, 400)
      const who = identify(token)
      // L'admin teste : tout s'ouvre sans dépenser (le navigateur traite déjà un admin comme tout débloqué).
      if (who.admin) {
        const view = ledger.view(who.wallet)
        return c.json({ paid: 0, credits: view.credits, unlocks: view.unlocks, admin: true })
      }
      const done = await ledger.unlock(who.wallet, body.data.keys)
      if (!done.ok) return c.json({ error: `Il te manque ${done.need - done.wallet.credits} crédits.`, need: done.need, credits: done.wallet.credits }, 402)
      return c.json({ paid: done.paid, credits: done.wallet.credits, unlocks: done.wallet.unlocks })
    }),
  )

  // --- Montage en 3D (début) ---
  /**
   * Lance un montage : débite ASSEMBLY_PRICE une seule fois par `launchId` et donne le détail du PC de cette config (clé `pc`)
   * dans le même mouvement. Le même `launchId` renvoyé (rechargement, double clic, réseau qui rejoue) ne débite plus rien.
   */
  routes.post(
    '/api/assembly/start',
    safely('montage', async (c) => {
      const token = tokenOf(c)
      if (!token) return c.json({ error: 'Portefeuille manquant. Recharge la page.' }, 401)
      const body = AssemblyBody.safeParse(await c.req.json().catch(() => null))
      if (!body.success) return c.json({ error: 'Demande de montage invalide.' }, 400)
      const { launchId, print } = body.data
      const who = identify(token)
      if (who.admin) {
        const view = ledger.view(who.wallet)
        return c.json({ launchId, print, paid: 0, replay: false, admin: true, credits: view.credits, unlocks: view.unlocks })
      }
      const done = await ledger.spend(who.wallet, ASSEMBLY_PRICE, `montage:${launchId}`, [keyOf('pc', print)])
      if (!done.ok && done.reason === 'credits')
        return c.json({ error: `Le montage en 3D coûte ${creditsText(ASSEMBLY_PRICE)}. Il t’en manque ${(done.need - done.wallet.credits).toLocaleString('fr-FR')}.`, need: done.need, credits: done.wallet.credits }, 402)
      if (!done.ok) return c.json({ error: 'Ce lancement appartient à un autre portefeuille. Relance le montage.' }, 409)
      // Rejoué : on rend l'empreinte payée la première fois, pas celle demandée, pour ne rien débloquer de plus.
      const paidPrint = done.keys[0]?.split(':')[1] ?? print
      return c.json({ launchId, print: paidPrint, paid: done.paid, replay: done.replay, at: done.at, credits: done.wallet.credits, unlocks: done.wallet.unlocks })
    }),
  )
  // --- Montage en 3D (fin) ---

  // Les événements Stripe peuvent dépasser la limite des autres routes : on leur laisse de la place.
  routes.post('/api/stripe/webhook', bodyLimit({ maxSize: 1_000_000, onError: (c) => c.json({ error: 'Événement trop gros.' }, 413) }), async (c) => {
    if (!gateway.webhook) return c.json({ error: 'Le secret du webhook Stripe n’est pas donné au serveur.' }, 503)
    const raw = await c.req.text()
    let event: StripeEvent
    try {
      event = await gateway.verify(raw, c.req.header('stripe-signature'))
    } catch {
      return c.json({ error: 'Signature invalide.' }, 400)
    }
    try {
      if (event.kind === 'paid') await credit(event.session)
      else if (event.kind === 'refunded') await ledger.revoke(event.paymentIntent)
    } catch (error) {
      // Une erreur 500 fait réessayer Stripe, c'est ce qu'on veut quand le disque a refusé d'écrire.
      console.error('[paiement:webhook]', error instanceof Error ? `${error.name}: ${error.message}` : error)
      return c.json({ error: 'Pas pu enregistrer.' }, 500)
    }
    return c.json({ received: true })
  })

  const unlocked = (token: string | undefined, state: string): Record<Section, boolean> => {
    const who = identify(token)
    const owned = new Set(who.wallet ? ledger.view(who.wallet).unlocks : [])
    const prefs = decodeState(state).prefs
    return Object.fromEntries(SECTIONS.map((s) => [s, who.admin || owned.has(keyOf(s, fingerprint(prefs, s)))])) as Record<Section, boolean>
  }

  return { mode: gateway.mode, routes, unlocked }
}
