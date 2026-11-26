import { describe, expect, test } from 'vitest'
import { CATEGORIES, DEFAULT_PREFS, type Prefs } from '../src/core/model'
import { FULL_SETUP, GEAR_FIELDS, PACKS, PC_FIELDS, SAMPLE, SECTIONS, SECTION_OF, SECTION_PRICE, fingerprint, keyOf, packOf, price, revealed, type Section } from '../src/core/credits'

const prefs = (p: Partial<Prefs> = {}): Prefs => ({ ...DEFAULT_PREFS, ...p })

const subsets = (list: readonly Section[]): Section[][] => list.reduce<Section[][]>((all, s) => [...all, ...all.map((x) => [...x, s])], [[]])

describe('tarifs en crédits', () => {
  test('un setup complet vaut 1000 crédits, le PC seul 500', () => {
    expect(FULL_SETUP).toBe(1000)
    expect(price([...SECTIONS])).toBe(1000)
    expect(price(['pc'])).toBe(500)
    expect(price([])).toBe(0)
  })

  test('chaque section a un prix, et la somme des prix à l’unité dépasse le setup complet', () => {
    const sum = SECTIONS.reduce((n, s) => n + SECTION_PRICE[s], 0)
    expect(sum).toBeGreaterThan(FULL_SETUP)
  })

  test('deux fois la même section ne se paie qu’une fois', () => {
    expect(price(['pc', 'pc'])).toBe(500)
  })

  test('prendre deux sections ou plus ensemble coûte moins que les prendre à l’unité', () => {
    for (const subset of subsets(SECTIONS).filter((s) => s.length >= 2)) {
      const apart = subset.reduce((n, s) => n + SECTION_PRICE[s], 0)
      expect(price(subset), subset.join()).toBeLessThan(apart)
    }
  })

  test('acheter en plusieurs fois ne coûte jamais moins que tout d’un coup', () => {
    for (const first of subsets(SECTIONS).filter((s) => s.length > 0 && s.length < SECTIONS.length)) {
      const rest = SECTIONS.filter((s) => !first.includes(s))
      expect(price(first) + price(rest), `${first.join()} puis ${rest.join()}`).toBeGreaterThanOrEqual(FULL_SETUP)
    }
  })

  test('ajouter une section ne baisse jamais le prix', () => {
    for (const subset of subsets(SECTIONS)) for (const s of SECTIONS) expect(price([...subset, s])).toBeGreaterThanOrEqual(price(subset))
  })

  test('le prix est un multiple de 50 crédits', () => {
    for (const subset of subsets(SECTIONS)) expect(price(subset) % 50).toBe(0)
  })
})

describe('paquets de crédits', () => {
  test('les quatre paquets de départ', () => {
    expect(PACKS.map((p) => [p.credits, p.cents])).toEqual([
      [1000, 299],
      [2000, 500],
      [5000, 700],
      [10000, 1000],
    ])
  })

  test('plus on prend gros, moins le crédit coûte', () => {
    const rates = PACKS.map((p) => p.cents / p.credits)
    for (let i = 1; i < rates.length; i++) expect(rates[i]!).toBeLessThan(rates[i - 1]!)
  })

  test('le plus petit paquet paie exactement un setup complet', () => {
    expect(PACKS[0]!.credits).toBe(FULL_SETUP)
  })

  test('chaque paquet a un identifiant unique, retrouvé par packOf', () => {
    expect(new Set(PACKS.map((p) => p.id)).size).toBe(PACKS.length)
    for (const p of PACKS) expect(packOf(p.id)).toBe(p)
    expect(packOf('gratuit')).toBeUndefined()
    expect(packOf('__proto__')).toBeUndefined()
  })
})

describe('sections du setup', () => {
  test('chaque catégorie d’accessoire appartient à une section autre que le PC', () => {
    for (const c of CATEGORIES) expect(['peripheriques', 'confort'], c).toContain(SECTION_OF[c])
  })

  test('l’écran est dans les périphériques, le bureau et la chaise dans le confort', () => {
    expect(SECTION_OF.ecran).toBe('peripheriques')
    expect(SECTION_OF.bureau).toBe('confort')
    expect(SECTION_OF.chaise).toBe('confort')
  })
})

describe('empreinte d’une config', () => {
  test('le même réglage donne la même empreinte, quel que soit l’ordre des magasins', () => {
    expect(fingerprint(prefs({ stores: ['amazon', 'leboncoin'] }), 'pc')).toBe(fingerprint(prefs({ stores: ['leboncoin', 'amazon'] }), 'pc'))
  })

  test('changer le budget du PC change l’empreinte du PC, pas celle du setup', () => {
    const a = prefs({ budget: 1600 })
    const b = prefs({ budget: 1700 })
    expect(fingerprint(a, 'pc')).not.toBe(fingerprint(b, 'pc'))
    expect(fingerprint(a, 'peripheriques')).toBe(fingerprint(b, 'peripheriques'))
    expect(fingerprint(a, 'confort')).toBe(fingerprint(b, 'confort'))
  })

  test('changer le budget du setup change son empreinte, pas celle du PC', () => {
    const a = prefs({ gearBudget: 900 })
    const b = prefs({ gearBudget: 1000 })
    expect(fingerprint(a, 'pc')).toBe(fingerprint(b, 'pc'))
    expect(fingerprint(a, 'peripheriques')).not.toBe(fingerprint(b, 'peripheriques'))
  })

  test('l’usage et la netteté changent toutes les empreintes', () => {
    for (const s of SECTIONS) {
      expect(fingerprint(prefs({ usage: 'esport' }), s), s).not.toBe(fingerprint(prefs(), s))
      expect(fingerprint(prefs({ resolution: '4k' }), s), s).not.toBe(fingerprint(prefs(), s))
    }
  })

  test('deux sections d’une même config ont des clés différentes', () => {
    expect(new Set(SECTIONS.map((s) => keyOf(s, fingerprint(prefs(), s)))).size).toBe(SECTIONS.length)
  })

  test('l’empreinte d’une config donnée ne change jamais d’une version à l’autre (valeurs figées)', () => {
    expect(fingerprint(DEFAULT_PREFS, 'pc')).toBe('2b7qp2lf620')
    expect(fingerprint(DEFAULT_PREFS, 'peripheriques')).toBe('1tuto4ict64')
  })

  test.each(PC_FIELDS)('le réglage %s du PC change l’empreinte du PC', (field) => {
    const other: Record<string, unknown> = { budget: 2000, usage: 'esport', resolution: '4k', gpuBrand: 'amd', cpuBrand: 'intel', color: 'blanc', rgb: 'oui', quiet: true, compact: true, wifi: true, minRam: 32, minStorage: 2000, stores: ['amazon'] }
    expect(fingerprint(prefs({ [field]: other[field] } as Partial<Prefs>), 'pc')).not.toBe(fingerprint(prefs(), 'pc'))
  })

  test('gearBudget ne touche pas le PC, et les réglages du PC seuls ne touchent pas le setup', () => {
    expect(fingerprint(prefs({ gearBudget: 123 }), 'pc')).toBe(fingerprint(prefs(), 'pc'))
    for (const patch of [{ budget: 2000 }, { gpuBrand: 'amd' }, { quiet: true }, { minRam: 32 }] as Partial<Prefs>[]) {
      expect(fingerprint(prefs(patch), 'confort')).toBe(fingerprint(prefs(), 'confort'))
    }
  })

  test('la liste des réglages du setup est celle de la spécification', () => {
    expect([...GEAR_FIELDS].sort()).toEqual(['color', 'gearBudget', 'resolution', 'rgb', 'stores', 'usage'])
  })

  test('une empreinte ne contient que des lettres minuscules et des chiffres, en longueur bornée', () => {
    for (const s of SECTIONS) expect(fingerprint(prefs(), s)).toMatch(/^[a-z0-9]{6,16}$/)
  })
})

describe('ce que l’aperçu laisse voir', () => {
  test('débloqué : tout se voit', () => {
    expect(revealed('pc', true, ['cpu', 'gpu', 'board', 'ram', 'ssd', 'psu', 'cooler', 'case'])).toEqual(new Set(['cpu', 'gpu', 'board', 'ram', 'ssd', 'psu', 'cooler', 'case']))
  })

  test('verrouillé : le PC laisse voir le processeur et la carte graphique, pas le reste', () => {
    const shown = revealed('pc', false, ['cpu', 'cooler', 'board', 'ram', 'gpu', 'ssd', 'psu', 'case'])
    expect([...shown].sort()).toEqual(['cpu', 'gpu'])
  })

  test('verrouillé : un échantillon par section du setup', () => {
    expect([...revealed('peripheriques', false, ['clavier', 'ecran', 'souris'])]).toEqual(['ecran'])
    expect(revealed('confort', false, ['chaise', 'bureau']).size).toBe(1)
  })

  test('verrouillé sans l’échantillon prévu : rien ne se voit, pour qu’on ne découvre pas tout en décochant des catégories', () => {
    expect(revealed('peripheriques', false, ['clavier', 'souris']).size).toBe(0)
    expect(revealed('confort', false, ['bureau', 'lampe']).size).toBe(0)
  })

  test('décocher les catégories une à une ne révèle jamais plus que l’échantillon', () => {
    const all = ['ecran', 'clavier', 'souris', 'tapis', 'casque']
    const seen = new Set<string>()
    for (const drop of all) for (const id of revealed('peripheriques', false, all.filter((c) => c !== drop))) seen.add(id)
    expect([...seen]).toEqual(['ecran'])
  })

  test('verrouillé sans aucune ligne : rien à montrer, sans planter', () => {
    expect(revealed('confort', false, []).size).toBe(0)
  })

  test('l’échantillon n’est jamais le PC entier', () => {
    expect(SAMPLE.pc.length).toBeLessThan(8)
  })
})
