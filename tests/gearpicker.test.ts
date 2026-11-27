import { describe, expect, test } from 'vitest'
import { gearOf } from '../src/core/gear'
import { composeGear, pickGear, splitBudget } from '../src/core/gearpicker'
import { CATEGORIES, DEFAULT_PREFS, STORES, type Category, type Prefs } from '../src/core/model'
import { DEFAULT_CATEGORIES } from '../src/core/share'

const prefs = (over: Partial<Prefs> = {}): Prefs => ({ ...DEFAULT_PREFS, ...over })

describe('pickGear', () => {
  test('la première proposition tient dans le budget', () => {
    for (const category of CATEGORIES)
      for (const budget of [40, 90, 200, 600]) {
        const [first] = pickGear(category, budget, prefs())
        expect(first, category).toBeDefined()
        if (!first!.overBudget) expect(first!.offer.price).toBeLessThanOrEqual(budget)
      }
  })

  test('propose au plus trois articles, sans doublon', () => {
    for (const category of CATEGORIES) {
      const ids = pickGear(category, 120, prefs()).map((p) => p.item.id)
      expect(ids.length).toBeLessThanOrEqual(3)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  test('un budget trop petit donne le moins cher, annoncé comme au-dessus', () => {
    const [first] = pickGear('ecran', 5, prefs({ stores: ['amazon'] }))
    expect(first!.overBudget).toBe(true)
    expect(first!.label).toBe('Le moins cher')
  })

  test('plus de budget donne un choix au moins aussi bon', () => {
    for (const category of CATEGORIES) {
      let last = 0
      for (let budget = 20; budget <= 1500; budget += 20) {
        const [first] = pickGear(category, budget, prefs())
        if (first!.overBudget) continue
        expect(first!.item.rank, `${category} ${budget}`).toBeGreaterThanOrEqual(last)
        last = first!.item.rank
      }
    }
  })

  test('préfère le blanc quand on le demande, à qualité proche', () => {
    const [first] = pickGear('souris', 200, prefs({ color: 'blanc' }))
    expect(first!.item.look).toBe('blanc')
  })

  test('ne sort jamais des magasins cochés', () => {
    for (const store of STORES)
      for (const category of CATEGORIES)
        for (const pick of pickGear(category, 300, prefs({ stores: [store] }))) expect(pick.offer.store).toBe(store)
  })
})

describe('netteté visée', () => {
  test('en 4K, l’écran proposé est en 4K dès que le budget le permet', () => {
    expect(pickGear('ecran', 450, prefs({ resolution: '4k' }))[0]!.item.shape.res).toBe('4k')
  })

  test('en 1440p, jamais un écran 1080p si un 1440p tient dans le budget', () => {
    expect(pickGear('ecran', 160, prefs({ resolution: '1440p', stores: ['amazon'] }))[0]!.item.shape.res).toBe('1440p')
  })

  test('chaque écran dit sa netteté', () => {
    for (const g of gearOf('ecran')) expect(g.shape.res, g.id).toBeDefined()
  })
})

describe('splitBudget', () => {
  test('répartit tout, sans dépasser', () => {
    const cats: Category[] = ['ecran', 'clavier', 'souris', 'casque', 'bureau', 'chaise']
    const split = splitBudget(1000, cats)
    const sum = cats.reduce((n, c) => n + split[c]!, 0)
    expect(sum).toBeLessThanOrEqual(1000)
    expect(sum).toBeGreaterThan(950)
    expect(split.ecran!).toBeGreaterThan(split.souris!)
  })

  test('aucune catégorie ne casse rien', () => {
    expect(splitBudget(500, [])).toEqual({})
  })
})

describe('composeGear', () => {
  const cats: Category[] = ['ecran', 'clavier', 'souris', 'tapis', 'casque', 'micro', 'bureau', 'chaise']

  test.each([600, 900, 1500, 3000])('reste sous %i €', (gearBudget) => {
    const gear = composeGear(prefs({ gearBudget }), { categories: cats })
    expect(gear.total).toBeLessThanOrEqual(gearBudget)
    expect(gear.missing).toBe(0)
    expect(gear.lines.map((l) => l.category)).toEqual(cats)
  })

  test('un budget impossible dit combien il manque', () => {
    const gear = composeGear(prefs({ gearBudget: 60, stores: ['amazon'] }), { categories: cats })
    expect(gear.missing).toBeGreaterThan(0)
    expect(gear.lines).toHaveLength(cats.length)
  })

  test('un plafond par catégorie est respecté', () => {
    const gear = composeGear(prefs({ gearBudget: 3000 }), { categories: cats, caps: { souris: 30 } })
    expect(gear.lines.find((l) => l.category === 'souris')!.price).toBeLessThanOrEqual(30)
  })

  test('un plafond sous le moins cher donne le moins cher, pas le plus cher', () => {
    const gear = composeGear(prefs({ gearBudget: 1500, stores: ['amazon'] }), { categories: ['ecran'], caps: { ecran: 50 } })
    expect(gear.lines[0]!.price).toBeLessThan(100)
  })

  test('un choix manuel est gardé', () => {
    const gear = composeGear(prefs({ gearBudget: 900 }), { categories: cats, custom: { souris: 'souris-g305' } })
    expect(gear.lines.find((l) => l.category === 'souris')!.item.id).toBe('souris-g305')
  })

  test('une catégorie absente des magasins cochés est nommée', () => {
    const gear = composeGear(prefs({ gearBudget: 900, stores: ['aliexpress'] }), { categories: ['bureau', 'souris'] })
    expect(gear.unavailable).toContain('bureau')
    expect(gear.lines.map((l) => l.category)).toEqual(['souris'])
  })
})

describe('demandes précises', () => {
  test('une marque nommée passe devant pour sa catégorie', () => {
    const [first] = pickGear('souris', 200, prefs({ brands: { souris: ['Razer'] } }))
    expect(first!.item.brand).toBe('Razer')
  })

  test('une marque refusée n’est plus le premier choix', () => {
    const [plain] = pickGear('souris', 200, prefs())
    const [first] = pickGear('souris', 200, prefs({ avoidBrands: [plain!.item.brand] }))
    expect(first!.item.brand).not.toBe(plain!.item.brand)
  })

  test('l’écran demandé : OLED et taille', () => {
    const [first] = pickGear('ecran', 1300, prefs({ screen: { oled: true, inches: 32 } }))
    expect(first!.item.facts.join()).toContain('OLED')
    expect(first!.item.shape.inches).toBe(32)
  })
})

describe('setup par défaut', () => {
  test('bras d’écran et micro en font partie', () => {
    expect(DEFAULT_CATEGORIES).toEqual(expect.arrayContaining(['bras', 'micro']))
  })

  test('le budget par défaut prend un micro sur bras et reste dedans', () => {
    const gear = composeGear(prefs(), { categories: DEFAULT_CATEGORIES })
    expect(gear.missing).toBe(0)
    expect(gear.lines.find((l) => l.category === 'micro')!.item.shape.arm).toBe(true)
    expect(gear.lines.map((l) => l.category)).toContain('bras')
  })

  test('un petit budget garde le micro le moins cher plutôt que de dépasser', () => {
    const gear = composeGear(prefs({ gearBudget: 200 }), { categories: DEFAULT_CATEGORIES })
    expect(gear.missing).toBe(0)
    expect(gear.lines.find((l) => l.category === 'micro')!.item.shape.arm).toBeFalsy()
  })

  test('le catalogue a des micros sur bras à plusieurs prix', () => {
    const arms = gearOf('micro').filter((g) => g.shape.arm)
    expect(arms.length).toBeGreaterThanOrEqual(4)
    expect(Math.min(...arms.map((g) => g.offers.amazon?.price ?? g.offers.aliexpress?.price ?? Infinity))).toBeLessThan(70)
  })
})

