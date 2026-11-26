import { describe, expect, test } from 'vitest'
import { GEAR } from '../src/core/gear'
import { CATEGORIES, KINDS, STORES } from '../src/core/model'
import { PARTS } from '../src/core/parts'

const everything = [...PARTS, ...GEAR]

describe('catalogue', () => {
  test('identifiants uniques', () => {
    expect(new Set(everything.map((p) => p.id)).size).toBe(everything.length)
  })

  test('chaque article a un nom, une marque, une recherche et au moins une offre', () => {
    for (const item of everything) {
      expect(item.name.length, item.id).toBeGreaterThan(2)
      expect(item.brand.length, item.id).toBeGreaterThan(0)
      expect(item.query.length, item.id).toBeGreaterThan(2)
      expect(Object.keys(item.offers).length, item.id).toBeGreaterThan(0)
    }
  })

  test('prix finis, positifs, et seules les pièces « incluses » sont à zéro', () => {
    for (const item of everything)
      for (const store of STORES) {
        const offer = item.offers[store]
        if (!offer) continue
        expect(Number.isFinite(offer.price), item.id).toBe(true)
        if (['cooler-stock', 'gpu-none'].includes(item.id)) expect(offer.price).toBe(0)
        else expect(offer.price, item.id).toBeGreaterThan(0)
      }
  })

  test('chaque type de pièce existe dans chaque magasin', () => {
    for (const kind of KINDS)
      for (const store of STORES)
        expect(PARTS.some((p) => p.kind === kind && p.offers[store]), `${kind} ${store}`).toBe(true)
  })

  test('chaque catégorie du setup a au moins trois choix', () => {
    for (const category of CATEGORIES)
      expect(GEAR.filter((g) => g.category === category).length, category).toBeGreaterThanOrEqual(3)
  })

  test('l’occasion est toujours annoncée comme une estimation', () => {
    for (const item of everything) if (item.offers.leboncoin) expect(item.offers.leboncoin.basis, item.id).toBe('estime')
  })

  test('aucun tiret cadratin dans les textes', () => {
    for (const item of everything) expect(JSON.stringify(item), item.id).not.toMatch(/[—–]/)
  })
})
