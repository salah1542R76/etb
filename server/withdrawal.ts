import { Hono } from 'hono'
import { z } from 'zod'
import { EMAIL, intended } from './auth'
import { visitor, type Guard } from './guard'
import type { Mailer } from './mail'

/**
 * La fonction « Renoncer au contrat » (Code de la consommation, L221-21 et D221-5) : nom, achat concerné et adresse
 * pour l'accusé de réception, sans connexion. Le remboursement se fait ensuite dans Stripe, ce qui retire les crédits.
 */
export interface WithdrawalOptions {
  mailer: Mailer
  /** L'adresse du vendeur, qui reçoit les déclarations. */
  contact: string
  /** L'envoi d'e-mails est ouvert à tous : le plafond protège le quota et les boîtes des autres. */
  guard: Guard
  now?: () => number
}

/** Adresse web, e-mail ou nom de domaine : beaucoup de messageries les rendent cliquables. « J.Dupont » et « 2.99 » passent. */
const LINK = /:\/\/|www\.|@|[\p{L}\p{N}-]{2,}\.\p{L}{2,}/iu

/** Un texte libre part dans un e-mail vers une adresse choisie par le visiteur : une seule ligne, et aucun lien. */
const line = (max: number) =>
  z
    .string()
    .max(max)
    .transform((s) => s.replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim())
    .pipe(z.string().min(2).refine((s) => !LINK.test(s)))

const Body = z.object({ name: line(100), purchase: line(500), email: EMAIL })

const paris = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

export function createWithdrawal({ mailer, contact, guard, now = Date.now }: WithdrawalOptions): Hono {
  const routes = new Hono()

  // shortcut: la seule trace d’une demande est l’e-mail au vendeur ; l’enregistrer aussi sur le site si la boîte de contact n’est pas fiable.
  routes.post('/api/withdraw', async (c) => {
    // Un autre site ne peut pas envoyer ce type de contenu à l’insu de ses visiteurs : le navigateur le bloque.
    if (!/^application\/json\b/i.test(c.req.header('content-type') ?? '')) return c.json({ error: 'Demande refusée.' }, 415)
    const body = Body.safeParse(await c.req.json().catch(() => null))
    if (!body.success) return c.json({ error: 'Remplis les trois champs : ton nom, l’achat concerné et une adresse e-mail valable, sans adresse de site ni e-mail dans le nom et l’achat.' }, 400)
    const meant = intended(body.data.email)
    if (meant) return c.json({ error: `L’adresse semble mal écrite. Voulais-tu dire ${meant} ? Corrige-la puis confirme.` }, 400)
    const verdict = guard.take(visitor(c))
    if (!verdict.ok) {
      c.header('retry-after', String(verdict.retryAfter))
      return c.json({ error: `Ta demande n’a PAS été envoyée : le formulaire a atteint sa limite. Envoie-la par e-mail à ${contact}.` }, 429)
    }
    const { name, purchase, email } = body.data
    const at = `${paris.format(now())} (heure de Paris)`
    const declaration = `Je me rétracte du contrat de fourniture de crédits Établi ci-dessous.\n\nNom : ${name}\nAchat concerné : ${purchase}\nE-mail pour l'accusé de réception : ${email}\nEnvoyée le : ${at}`
    const log = (error: unknown) => console.error('[rétractation:envoi]', error instanceof Error ? error.message : error)
    // Le vendeur d'abord : on n'accuse jamais réception d'une demande qu'il n'a pas.
    try {
      await mailer.send({ to: contact, subject: 'Rétractation à traiter (Établi)', text: `${declaration}\n\nÀ faire : rembourser ce paiement dans Stripe sous 14 jours.` })
    } catch (error) {
      log(error)
      return c.json({ error: `Ta demande n’a pas pu partir. Réessaie, ou écris à ${contact}.` }, 502)
    }
    let receiptSent = true
    try {
      await mailer.send({ to: email, subject: 'Accusé de réception de ta rétractation (Établi)', text: `Nous avons bien reçu ta déclaration. Garde ce message.\n\n${declaration}\n\nContact : ${contact}` })
    } catch (error) {
      log(error)
      receiptSent = false
      await mailer.send({ to: contact, subject: 'Accusé non envoyé : à envoyer toi-même (Établi)', text: `L’accusé de réception n’a pas pu partir vers ${email}. Envoie-le toi-même avec ce contenu :\n\n${declaration}` }).catch(log)
    }
    return c.json({ received: true, receiptSent, at })
  })

  return routes
}
