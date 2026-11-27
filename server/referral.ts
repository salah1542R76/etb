import { createHash } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { REFERRAL } from '../src/core/referral'
import { DEVICE_ID, deviceHash } from './auth'
import type { Ledger } from './ledger-core'

/**
 * Le parrainage vu par le compte connecté : son lien, combien de personnes il a invitées et ce que ça a rapporté.
 * Les récompenses elles-mêmes sont données par le registre, au premier achat payé du filleul (voir ledger-core.ts).
 */
export interface ReferralOptions {
  ledger: Ledger
  /** Le jeton d'appareil valable envoyé par le navigateur, ou `undefined`. */
  tokenOf: (c: Context) => string | undefined
  /** Adresse du site, sans barre finale : le lien partagé doit mener au vrai site, pas à l'en-tête d'une requête. */
  site: (c: Context) => string
}

export function createReferral({ ledger, tokenOf, site }: ReferralOptions): Hono {
  const routes = new Hono()

  routes.get('/api/parrainage', async (c) => {
    const token = tokenOf(c)
    const session = token ? ledger.session(createHash('sha256').update(token).digest('hex')) : undefined
    if (!session) return c.json({ error: 'Connecte-toi pour avoir ton lien de parrainage.' }, 401)
    const device = c.req.header('x-appareil')
    try {
      const view = await ledger.referral(session.email, device && DEVICE_ID.test(device) ? deviceHash(device) : undefined)
      return c.json({ ...view, link: `${site(c)}/?parrain=${view.code}`, referrer: REFERRAL.referrer, referee: REFERRAL.referee, perMonth: REFERRAL.perMonth })
    } catch (error) {
      console.error('[parrainage]', error instanceof Error ? `${error.name}: ${error.message}` : error)
      return c.json({ error: 'Le parrainage ne répond pas pour le moment. Réessaie dans un instant.' }, 502)
    }
  })

  return routes
}
