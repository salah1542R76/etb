import type Anthropic from '@anthropic-ai/sdk'
import { findOffers, type Ask, type FoundOffer } from '../finder'
import type { PriceProvider } from './registry'

/**
 * Source « recherche web » : Claude cherche sur les sites des magasins cochés et recopie le prix écrit dans le résultat.
 * Les adresses sont celles que la recherche a vraiment renvoyées (voir finder.ts). Il faut ANTHROPIC_API_KEY.
 */
export function claudePrices(client: Anthropic, find: (client: Anthropic, ask: Ask) => Promise<FoundOffer[]> = findOffers): PriceProvider {
  return {
    id: 'claude',
    label: 'Recherche web (Claude)',
    // Jusqu'à trois tours de recherche : plus long qu'une API de marchand.
    timeoutMs: 100_000,
    lookup: (item) => find(client, { name: item.name, query: item.query, price: item.price, stores: item.stores }),
  }
}
