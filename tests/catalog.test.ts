import { describe, expect, test } from 'vitest'
import { GAMES } from '../src/core/games'
import { GEAR } from '../src/core/gear'
import { CATEGORIES, KINDS, STORES, type Gear, type Part } from '../src/core/model'
import { PARTS, findPart, partsOf } from '../src/core/parts'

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

/** Ce qui compte pour choisir, par type de pièce : [à égalité obligatoire, plus c'est haut mieux c'est, plus c'est bas mieux c'est]. */
function specs(p: Part): { same: unknown[]; more: number[]; less: number[] } {
  switch (p.kind) {
    case 'cpu':
      return { same: [p.socket], more: [p.game, p.work, +p.igpu, +p.boxedCooler], less: [p.watts] }
    case 'gpu':
      return { same: [p.vendor], more: [p.game, p.work, p.vram], less: [p.watts, p.length] }
    case 'board':
      return { same: [p.socket, p.ram, p.size], more: [+p.wifi, p.tier], less: [] }
    case 'ram':
      return { same: [p.type, p.gb], more: [p.mhz], less: [] }
    case 'ssd':
      return { same: [p.gb], more: [p.gen], less: [] }
    case 'psu':
      return { same: [], more: [p.watts, p.tier, +p.modular], less: [] }
    case 'case':
      return { same: [p.fits.join(), p.style], more: [p.gpuMax, p.coolerMax, p.radMax, p.fans], less: [] }
    case 'cooler':
      return { same: [p.type, p.rad], more: [p.tdp, p.quiet, +!!p.lcd, +!!p.dual], less: [p.type === 'air' ? p.height : 0] }
  }
}

/** a vaut au moins b partout, vendu partout où b l'est, jamais plus cher, et mieux quelque part. */
function dominates(a: Part, b: Part): boolean {
  if (a.kind !== b.kind || a.look !== b.look || a.rgb !== b.rgb) return false
  const x = specs(a)
  const y = specs(b)
  if (x.same.some((v, i) => v !== y.same[i])) return false
  if (x.more.some((v, i) => v < y.more[i]!) || x.less.some((v, i) => v > y.less[i]!)) return false
  let better = x.more.some((v, i) => v > y.more[i]!) || x.less.some((v, i) => v < y.less[i]!)
  for (const store of STORES) {
    const ob = b.offers[store]
    if (!ob) continue
    const oa = a.offers[store]
    if (!oa || oa.price > ob.price) return false
    if (oa.price < ob.price) better = true
  }
  return better
}

describe('pièces du PC', () => {
  test('les variantes d’une même puce ont la même puissance', () => {
    const byChip = new Map<string, { game: number; work: number; id: string }>()
    for (const g of partsOf('gpu')) {
      const key = `${g.chip} ${g.vram}`
      const seen = byChip.get(key)
      if (seen) expect([g.game, g.work], `${g.id} contre ${seen.id}`).toEqual([seen.game, seen.work])
      else byChip.set(key, g)
    }
  })

  test('aucune pièce n’est battue en tout par une autre, à couleur et lumières égales', () => {
    // Les SSD se distinguent par leur endurance et leur cache, que le catalogue ne décrit pas : on les laisse de côté.
    const judged = PARTS.filter((p) => p.kind !== 'ssd')
    const beaten = judged.flatMap((b) => judged.filter((a) => a !== b && dominates(a, b)).map((a) => `${b.id} battue par ${a.id}`))
    expect(beaten).toEqual([])
  })

  test('les cartes graphiques et processeurs des mesures de jeux existent toujours', () => {
    for (const g of GAMES) {
      for (const a of g.anchors) {
        expect(findPart(a.gpu)?.kind, `${g.id} ${a.gpu}`).toBe('gpu')
        // Le processeur du banc est parfois seulement décrit (« non indiqué ») : on ne vérifie que les identifiants.
        if (a.cpu.startsWith('cpu-')) expect(findPart(a.cpu)?.kind, `${g.id} ${a.cpu}`).toBe('cpu')
      }
      if (g.cpuCap) expect(findPart(g.cpuCap.cpu)?.kind, `${g.id} ${g.cpuCap.cpu}`).toBe('cpu')
    }
  })

  test('une carte graphique de 24 Go au moins existe pour l’IA', () => {
    expect(partsOf('gpu').some((g) => g.vram >= 24 && g.vendor !== 'integre' && g.offers.leboncoin)).toBe(true)
  })
})

describe('setup', () => {
  test('aucun écran n’est battu par un autre de même taille et définition, au même prix ou moins', () => {
    const screens = GEAR.filter((g): g is Gear => g.category === 'ecran')
    const key = (g: Gear) => `${g.shape.res} ${g.shape.inches} ${!!g.shape.ultrawide} ${g.look}`
    // Vendu partout où l'autre l'est, jamais plus cher.
    const cheaper = (a: Gear, b: Gear) => STORES.every((s) => !b.offers[s] || (a.offers[s] && a.offers[s].price <= b.offers[s].price))
    const strictly = (a: Gear, b: Gear) => a.rank > b.rank || STORES.some((s) => b.offers[s] && a.offers[s]!.price < b.offers[s].price)
    const beaten = screens.flatMap((b) =>
      screens.filter((a) => a !== b && key(a) === key(b) && a.rank >= b.rank && cheaper(a, b) && strictly(a, b)).map((a) => `${b.id} battu par ${a.id}`),
    )
    expect(beaten).toEqual([])
  })
})
