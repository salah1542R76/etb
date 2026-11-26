import { describe, expect, test } from 'vitest'
import { STORES } from '../src/core/model'
import { STORE_INFO, isStoreUrl, searchUrl } from '../src/core/stores'
import { euros } from '../src/core/money'

describe('liens de recherche', () => {
  test('chaque lien mène au bon magasin, en https', () => {
    for (const store of STORES) {
      const url = new URL(searchUrl(store, 'RTX 5070 12 Go', 900))
      expect(url.protocol).toBe('https:')
      expect(isStoreUrl(store, url.href)).toBe(true)
    }
  })

  test('la recherche et le prix maximum y sont', () => {
    expect(new URL(searchUrl('leboncoin', 'RTX 3070', 300)).searchParams.get('text')).toBe('RTX 3070')
    expect(new URL(searchUrl('leboncoin', 'RTX 3070', 300)).searchParams.get('price')).toContain('300')
    expect(new URL(searchUrl('amazon', 'RTX 5070', 900)).searchParams.get('k')).toBe('RTX 5070')
    expect(searchUrl('aliexpress', 'Aula F75', 80)).toContain('maxPrice=80')
  })

  test('les caractères spéciaux ne cassent pas l’adresse', () => {
    for (const store of STORES) expect(() => new URL(searchUrl(store, 'be quiet! & co / 50 % "é"'))).not.toThrow()
  })
})

describe('isStoreUrl', () => {
  test.each([
    ['amazon', 'https://www.amazon.fr/dp/B0DYPFY7JG', true],
    ['amazon', 'https://amazon.fr/dp/B0DYPFY7JG', true],
    ['amazon', 'http://www.amazon.fr/dp/B0DYPFY7JG', false],
    ['amazon', 'https://www.amazon.fr.piege.com/dp/B0', false],
    ['amazon', 'https://piege-amazon.fr/dp/B0', false],
    ['leboncoin', 'https://www.leboncoin.fr/ad/accessoires_informatique/123', true],
    ['leboncoin', 'https://www.amazon.fr/dp/B0', false],
    ['aliexpress', 'https://fr.aliexpress.com/item/1005006254721048.html', true],
    ['aliexpress', 'https://user:pw@fr.aliexpress.com/item/1.html', false],
    ['aliexpress', 'javascript:alert(1)', false],
    ['aliexpress', 'pas une adresse', false],
  ] as const)('%s %s', (store, url, ok) => {
    expect(isStoreUrl(store, url)).toBe(ok)
  })
})

test('chaque magasin a un nom et un conseil', () => {
  for (const store of STORES) {
    expect(STORE_INFO[store].label.length).toBeGreaterThan(3)
    expect(STORE_INFO[store].advice.length).toBeGreaterThan(20)
  }
})

test('euros', () => {
  expect(euros(1234.5).replace(/\s/g, ' ')).toBe('1 235 €')
  expect(euros(0).replace(/\s/g, ' ')).toBe('0 €')
})
