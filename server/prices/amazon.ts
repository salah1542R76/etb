import type { Env } from '../assemble'
import type { PriceProvider } from './registry'

/**
 * Modèle pour une API officielle de marchand, ici Amazon.
 *
 * L'ancienne Product Advertising API 5 a été retirée par Amazon en mai 2026 au profit de la « Creators API »
 * (OAuth 2.0, identifiants créés dans Associates Central, réservés aux affiliés validés) :
 * https://affiliate-program.amazon.com/creatorsapi/docs/en-us/paapiv5-deprecation
 *
 * Le connecteur n'est pas écrit : sans identifiants pour l'essayer, on ne devine pas le format des requêtes.
 * Tant que `lookup` n'existe pas, la source reste débranchée même si les clés sont données, et le démarrage le dit.
 * Pour l'écrire : obtenir le jeton OAuth, chercher par `item.query` sur amazon.fr, rendre une `RawOffer` par produit
 * (prix TTC en euros, disponibilité si l'API la donne, adresse https://www.amazon.fr/…), puis l'ajouter aux tests.
 */
export const AMAZON_KEYS = ['AMAZON_CREATORS_CLIENT_ID', 'AMAZON_CREATORS_CLIENT_SECRET', 'AMAZON_PARTNER_TAG'] as const

export function amazonPrices(env: Env, warn: (message: string) => void = console.warn): PriceProvider | undefined {
  const given = AMAZON_KEYS.filter((key) => env[key]?.trim())
  if (!given.length) return undefined
  warn(`[prix] ${given.join(', ')} donné, mais le connecteur Amazon n'est pas encore écrit (voir server/prices/amazon.ts) : la source reste débranchée.`)
  return undefined
}
