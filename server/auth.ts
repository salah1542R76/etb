import { createHash } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { z } from 'zod'
import { visitor, type Guard } from './guard'
import type { Ledger } from './ledger-core'
import type { Mailer } from './mail'
import { REFERRAL_CODE } from '../src/core/referral'

/**
 * Connexion par code à usage unique envoyé par e-mail. Pas de mot de passe : posséder la boîte mail suffit.
 * Une session est un jeton aléatoire gardé par l'appareil ; le serveur n'en garde que l'empreinte.
 */

export interface AuthOptions {
  ledger: Ledger
  mailer: Mailer
  /** Plafond d'envois de codes, par visiteur et par jour : chaque envoi coûte au compte d'e-mail. */
  guard: Guard
  /** Le jeton d'appareil valable envoyé par le navigateur, ou `undefined`. */
  tokenOf: (c: Context) => string | undefined
  /** Ce qu'on renvoie du compte après la connexion (solde, déblocages, admin). */
  describe: (token: string) => Record<string, unknown>
  now?: () => number
}

const CODE_TTL = 10 * 60_000
const RESEND_AFTER = 60_000
const MAX_TRIES = 5
/** Codes en attente gardés en mémoire au plus : au-delà, on refuse plutôt que de laisser la mémoire grossir. */
const PENDING_MAX = 10_000

export const EMAIL = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  // Stricte : pas de nom affiché ni de chevrons, sinon plusieurs « adresses » mèneraient à la même boîte.
  .regex(/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/)
/** Identifiant d'appareil du parrainage, tiré au hasard par le navigateur et gardé même après déconnexion. */
export const DEVICE_ID = /^[A-Za-z0-9_-]{32,64}$/
const StartBody = z.object({ email: EMAIL })
const VerifyBody = z.object({
  email: EMAIL,
  code: z.string().trim().regex(/^\d{6}$/),
  // Parrainage : un code ou un identifiant d'appareil mal formé est ignoré, il ne bloque jamais la connexion.
  parrain: z.string().trim().toLowerCase().regex(REFERRAL_CODE).optional().catch(undefined),
  appareil: z.string().regex(DEVICE_ID).optional().catch(undefined),
})

/**
 * Fautes de frappe courantes dans le domaine. Sans ce filet, l'e-mail rebondit, le service d'envoi bloque ensuite
 * l'adresse sans le dire, et la personne attend un code qui n'arrivera jamais.
 */
const TYPOS: Record<string, string> = { gamil: 'gmail', gmial: 'gmail', gmai: 'gmail', gmal: 'gmail', gmaill: 'gmail', gnail: 'gmail', hotmial: 'hotmail', hotmai: 'hotmail', outlok: 'outlook', outloo: 'outlook', yaho: 'yahoo', yahooo: 'yahoo', iclould: 'icloud', icoud: 'icloud' }

/** L'adresse qu'on voulait sans doute écrire, ou `undefined` si rien ne cloche. */
export function intended(email: string): string | undefined {
  const [user, domain = ''] = email.split('@')
  const [name = '', ...rest] = domain.split('.')
  let end = rest.join('.')
  const fixed = TYPOS[name] ?? name
  // « .con » n'existe pas ; Gmail n'a que « .com ».
  if (end === 'con' || (fixed === 'gmail' && end === 'co')) end = 'com'
  const better = `${user}@${fixed}.${end}`
  return better === email ? undefined : better
}

const hash = (text: string) => createHash('sha256').update(text).digest('hex')
/** Empreinte de l'identifiant d'appareil (parrainage) : préfixée pour ne jamais ressembler à celle d'un jeton. */
export const deviceHash = (id: string) => hash(`appareil:${id}`)
// Web Crypto : la même chose sur Node et sur Cloudflare.
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
/** Six chiffres tirés sans biais : on rejette la fin de l'intervalle qui ne fait pas un multiple d'un million. */
const newCode = () => {
  const box = new Uint32Array(1)
  do crypto.getRandomValues(box)
  while (box[0]! >= 4_294_000_000)
  return String(box[0]! % 1_000_000).padStart(6, '0')
}

export function createAuth({ ledger, mailer, guard, tokenOf, describe, now = Date.now }: AuthOptions): Hono {
  const routes = new Hono()
  // shortcut: codes en mémoire ; sur Cloudflare un réveil de l'objet les efface, il suffit alors d'en redemander un.
  const pending = new Map<string, { digest: string; until: number; sent: number; tries: number }>()

  const forget = () => {
    const t = now()
    for (const [email, p] of pending) if (p.until < t && p.sent + RESEND_AFTER < t) pending.delete(email)
  }

  routes.post('/api/auth/start', async (c) => {
    const body = StartBody.safeParse(await c.req.json().catch(() => null))
    if (!body.success) return c.json({ error: 'Écris une adresse e-mail valable.' }, 400)
    const { email } = body.data
    const meant = intended(email)
    if (meant) return c.json({ error: `L’adresse semble mal écrite. Voulais-tu dire ${meant} ? Corrige-la puis recommence.` }, 400)
    const t = now()
    forget()
    const previous = pending.get(email)
    if (previous && t - previous.sent < RESEND_AFTER) return c.json({ error: 'Un code vient de partir. Attends une minute avant d’en demander un autre.' }, 429)
    if (!previous && pending.size >= PENDING_MAX) return c.json({ error: 'Trop de connexions en cours. Réessaie dans quelques minutes.' }, 429)
    const verdict = guard.take(visitor(c))
    if (!verdict.ok) {
      c.header('retry-after', String(verdict.retryAfter))
      return c.json({ error: 'Trop de codes demandés. Réessaie plus tard.' }, 429)
    }
    const code = newCode()
    // Réservé avant l'envoi : des demandes simultanées pour la même adresse voient déjà ce code partir.
    const entry = { digest: hash(`${email}:${code}`), until: t + CODE_TTL, sent: t, tries: 0 }
    pending.set(email, entry)
    try {
      await mailer.send({
        to: email,
        subject: `Ton code Établi : ${code}`,
        text: `Ton code de connexion à Établi : ${code}\n\nIl marche 10 minutes. Si tu n'as rien demandé, ignore ce message : personne ne peut se connecter sans ce code.`,
      })
    } catch (error) {
      console.error('[connexion:envoi]', error instanceof Error ? error.message : error)
      if (pending.get(email) === entry) pending.delete(email)
      return c.json({ error: 'L’e-mail n’a pas pu partir. Réessaie dans un instant.' }, 502)
    }
    return c.json({ sent: true })
  })

  routes.post('/api/auth/verify', async (c) => {
    const body = VerifyBody.safeParse(await c.req.json().catch(() => null))
    if (!body.success) return c.json({ error: 'Le code fait 6 chiffres.' }, 400)
    const { email, code, parrain, appareil } = body.data
    const entry = pending.get(email)
    if (!entry || entry.until < now()) return c.json({ error: 'Ce code a expiré. Demande-en un nouveau.' }, 400)
    entry.tries++
    if (hash(`${email}:${code}`) !== entry.digest) {
      if (entry.tries >= MAX_TRIES) {
        // Plus de code valable : un nouveau peut être demandé tout de suite.
        pending.delete(email)
        return c.json({ error: 'Code incorrect, et c’était le dernier essai. Demande un nouveau code.' }, 400)
      }
      return c.json({ error: 'Code incorrect.' }, 400)
    }
    pending.delete(email)
    const current = tokenOf(c)
    const currentHash = current ? hash(current) : undefined
    // Les crédits d'un appareil non connecté rejoignent le compte ; une autre session ne se mélange jamais.
    const from = currentHash && !ledger.session(currentHash) ? currentHash : undefined
    const token = newToken()
    let referral: string | undefined
    try {
      // Parrainage : rattaché seulement à la création du compte, refusé si l'appareil ou la boîte mail est celle du parrain.
      referral = (await ledger.login(email, hash(token), from, { invite: parrain, device: appareil && deviceHash(appareil), current: currentHash })).referral
    } catch (error) {
      console.error('[connexion]', error instanceof Error ? `${error.name}: ${error.message}` : error)
      return c.json({ error: 'La connexion n’a pas pu être enregistrée. Réessaie dans un instant.' }, 502)
    }
    return c.json({ token, ...describe(token), ...(referral ? { parrain: referral } : {}) })
  })

  routes.post('/api/auth/logout', async (c) => {
    const token = tokenOf(c)
    if (token) {
      try {
        await ledger.logout(hash(token))
      } catch (error) {
        console.error('[déconnexion]', error instanceof Error ? error.message : error)
        return c.json({ error: 'La déconnexion n’a pas pu être enregistrée. Réessaie.' }, 502)
      }
    }
    return c.json({ ok: true })
  })

  return routes
}
