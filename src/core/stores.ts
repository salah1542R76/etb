import { bilingual } from '../i18n'
import { STORE_EN } from '../i18n/content-en'
import type { Store } from './model'

type StoreInfo = { label: string; kind: string; advice: string; domain: string }

const STORE_FR: Record<Store, StoreInfo> = {
  amazon: {
    label: 'Amazon',
    kind: 'Neuf',
    advice: 'Choisis « Expédié et vendu par Amazon » : les retours sont plus simples.',
    domain: 'amazon.fr',
  },
  leboncoin: {
    label: 'Leboncoin',
    kind: 'Occasion',
    advice: 'Demande une photo de la pièce en marche, paie par le site ou en main propre, jamais par virement.',
    domain: 'leboncoin.fr',
  },
  aliexpress: {
    label: 'AliExpress',
    kind: 'Neuf importé',
    advice: 'Vérifie le délai, la note du vendeur et si les taxes sont comprises. La garantie est souvent plus courte.',
    domain: 'aliexpress.com',
  },
}

/** Magasins, avec leur genre et le conseil d'achat dans la langue de l'interface. */
export const STORE_INFO: Record<Store, StoreInfo> = bilingual(STORE_FR, {
  amazon: { ...STORE_FR.amazon, ...STORE_EN.amazon },
  leboncoin: { ...STORE_FR.leboncoin, ...STORE_EN.leboncoin },
  aliexpress: { ...STORE_FR.aliexpress, ...STORE_EN.aliexpress },
})

export function searchUrl(store: Store, query: string, maxPrice?: number): string {
  const max = maxPrice && maxPrice > 0 ? Math.ceil(maxPrice) : undefined
  switch (store) {
    case 'amazon': {
      const url = new URL('https://www.amazon.fr/s')
      url.searchParams.set('k', query)
      if (max) url.searchParams.set('high-price', String(max))
      return url.href
    }
    case 'leboncoin': {
      const url = new URL('https://www.leboncoin.fr/recherche')
      url.searchParams.set('text', query)
      if (max) url.searchParams.set('price', `min-${max}`)
      return url.href
    }
    case 'aliexpress': {
      const slug = query.normalize('NFD').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase()
      const url = new URL(`https://fr.aliexpress.com/w/wholesale-${slug || 'pc'}.html`)
      if (max) url.searchParams.set('maxPrice', String(max))
      return url.href
    }
  }
}

/** Vrai seulement pour une page https du magasin, sans identifiants dans l'adresse. */
export function isStoreUrl(store: Store, raw: string): boolean {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false
  const { domain } = STORE_INFO[store]
  return url.hostname === domain || url.hostname.endsWith(`.${domain}`)
}
