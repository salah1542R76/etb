import { Hono } from 'hono'
import { z } from 'zod'
import { EMAIL } from './auth'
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

/** Un texte libre part dans un e-mail vers une adresse choisie par le visiteur : une seule ligne, et aucun lien. */
const line = (max: number) =>
  z
    .string()
    .max(max)
    .transform((s) => s.replace(/[\s\p{Cc}\p{Cf}]+/gu, ' ').trim())
    .pipe(z.string().min(2).refine((s) => !/:\/\/|www\./i.test(s)))

const Body = z.object({ name: line(100), purchase: line(500), email: EMAIL })

const paris = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })

export function createWithdrawal({ mailer, contact, guard, now = Date.now }: WithdrawalOptions): Hono {
  const routes = new Hono()

  routes.post('/api/withdraw', async (c) => {
    const body = Body.safeParse(await c.req.json().catch(() => null))
    if (!body.success) return c.json({ error: 'Remplis les trois champs : ton nom, l’achat concerné et une adresse e-mail valable, sans lien.' }, 400)
    const verdict = guard.take(visitor(c))
    if (!verdict.ok) {
      c.header('retry-after', String(verdict.retryAfter))
      return c.json({ error: `Trop de demandes envoyées. Écris directement à ${contact} : ta demande compte dès son envoi.` }, 429)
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
    }
    return c.json({ received: true, receiptSent, at })
  })

  return routes
}
