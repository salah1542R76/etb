import { describe, expect, test } from 'vitest'
import { issues } from '../src/core/compat'
import { compose, customise, swap } from '../src/core/composer'
import { fingerprint, SECTION_OF, SECTIONS, type Section } from '../src/core/credits'
import { composeGear } from '../src/core/gearpicker'
import { DEFAULT_PREFS, KINDS, type Category, type Prefs } from '../src/core/model'
import { OWNED_DEFAULT, OWNED_KEYS, genericOptions, ownedPart, readGeneric, validOwned } from '../src/core/owned'
import { ownedIssues, ownedLimits } from '../src/core/ownedcheck'
import { partsOf } from '../src/core/parts'
import { DEFAULT_STATE, decodeState, encodeState } from '../src/core/share'

const prefs = (over: Partial<Prefs> = {}): Prefs => ({ ...DEFAULT_PREFS, ...over })

describe('pièces déjà à toi : le composeur construit autour', () => {
  test('une carte graphique et un boîtier à soi ne sont ni proposés ni comptés', () => {
    const p = prefs({ budget: 1200, owned: { gpu: 'gpu-5070-pny', case: 'case-frame4000' } })
    const build = compose(p)
    expect(build.parts.gpu.id).toBe('gpu-5070-pny')
    expect(build.parts.case.id).toBe('case-frame4000')
    const mine = build.lines.filter((l) => l.owned).map((l) => l.part.kind)
    expect(mine.sort()).toEqual(['case', 'gpu'])
    for (const l of build.lines.filter((x) => x.owned)) expect(l.price).toBe(0)
    expect(build.total).toBeCloseTo(build.lines.reduce((n, l) => n + l.price, 0), 2)
    expect(build.total).toBeLessThanOrEqual(1200)
    expect(issues(build.parts)).toEqual([])
  })

  test('le budget libéré par la carte graphique va au reste', () => {
    const without = compose(prefs({ budget: 1400 }))
    const withGpu = compose(prefs({ budget: 1400, owned: { gpu: without.parts.gpu.id } }))
    expect(withGpu.parts.gpu.id).toBe(without.parts.gpu.id)
    expect(withGpu.total).toBeLessThan(without.total)
  })

  test('une alimentation à soi limite la carte graphique choisie', () => {
    const build = compose(prefs({ budget: 3000, owned: { psu: 'x-psu-550' } }))
    expect(build.parts.psu.watts).toBe(550)
    expect(issues(build.parts)).toEqual([])
  })

  test('une carte mère AM4 à soi impose un processeur AM4 et de la DDR4', () => {
    const build = compose(prefs({ budget: 1500, owned: { board: 'x-board-am4-ddr4-atx' } }))
    expect(build.parts.cpu.socket).toBe('AM4')
    expect(build.parts.ram.type).toBe('DDR4')
    expect(issues(build.parts)).toEqual([])
  })

  test('deux pièces à soi incompatibles restent, et le problème est dit clairement', () => {
    const p = prefs({ budget: 1500, owned: { psu: 'x-psu-550', gpu: 'gpu-5070ti' } })
    const build = compose(p)
    expect(build.parts.psu.id).toBe('x-psu-550')
    expect(build.parts.gpu.id).toBe('gpu-5070ti')
    const said = ownedIssues(build, p)
    expect(said.join(' ')).toMatch(/Ton alimentation de 550 W est juste pour ta RTX 5070 Ti : prévois [7-9][05]0 W\./)
    expect(said).toHaveLength(1)
    // Le reste profite du budget au lieu de tomber sur la config la moins chère.
    expect(build.missing).toBe(0)
    expect(build.total).toBeGreaterThan(800)
    // Le reste reste compatible : seul le conflit entre pièces à soi demeure.
    expect(issues(build.parts).every((i) => i.code === 'watts')).toBe(true)
  })

  test('processeur et carte mère à soi de sockets différents : signalé', () => {
    const p = prefs({ owned: { cpu: 'cpu-5600', board: 'x-board-am5-ddr5-atx' } })
    const build = compose(p)
    expect(build.parts.cpu.id).toBe('cpu-5600')
    expect(ownedIssues(build, p)[0]).toMatch(/^Ton processeur se branche en AM4, ta carte mère attend du AM5/)
  })

  test('la carte graphique trop longue pour le boîtier à soi', () => {
    const p = prefs({ owned: { gpu: 'gpu-5080-astral', case: 'x-case-matx' } })
    const build = compose(p)
    expect(ownedIssues(build, p).join(' ')).toMatch(/Ta RTX 5080 mesure 357 mm, ton boîtier en accepte 300 \(valeur supposée/)
  })

  test('un choix manuel ne remplace jamais une pièce à soi', () => {
    const p = prefs({ owned: { gpu: 'gpu-3060' } })
    const build = customise(p, { gpu: 'gpu-5070-pny' })
    expect(build.parts.gpu.id).toBe('gpu-3060')
    expect(swap(build, p, 'gpu-5070-pny').parts.gpu.id).toBe('gpu-3060')
  })

  test('toujours compatible avec chaque pièce générique seule', () => {
    for (const kind of KINDS)
      for (const { id } of genericOptions(kind)) {
        const build = compose(prefs({ budget: 1600, owned: { [kind]: id } }))
        expect(build.parts[kind].id, id).toBe(id)
        expect(issues(build.parts), id).toEqual([])
      }
  })

  test('un accessoire à soi est montré à 0 € et libère le budget du setup', () => {
    const base = composeGear(prefs(), { categories: ['ecran', 'chaise'] })
    const mine = composeGear(prefs({ owned: { ecran: 'x-ecran-27' } }), { categories: ['ecran', 'chaise'] })
    const screen = mine.lines.find((l) => l.category === 'ecran')!
    expect(screen.owned).toBe(true)
    expect(screen.price).toBe(0)
    expect(screen.item.shape.inches).toBe(27)
    expect(mine.total).toBeLessThan(base.total)
    const chair = (b: typeof base) => b.lines.find((l) => l.category === 'chaise')!.price
    expect(chair(mine)).toBeGreaterThanOrEqual(chair(base))
  })
})

describe('les déblocages déjà payés', () => {
  // Empreintes relevées avant l'arrivée des pièces à soi : elles ne doivent jamais bouger.
  test('sans pièce à soi, les empreintes restent celles d’avant', () => {
    const before = { pc: '2b7qp2lf620', peripheriques: '1tuto4ict64', confort: '1tuto4ict64' }
    const before2 = { pc: '5vaqhx8gnl', peripheriques: '0p9uck49w7', confort: '0p9uck49w7' }
    const other = prefs({ budget: 2400, usage: 'esport', color: 'blanc', gearBudget: 1500 })
    for (const s of SECTIONS) {
      expect(fingerprint(DEFAULT_PREFS, s)).toBe(before[s])
      expect(fingerprint({ ...DEFAULT_PREFS, owned: {} }, s)).toBe(before[s])
      expect(fingerprint({ ...DEFAULT_PREFS, owned: undefined }, s)).toBe(before[s])
      expect(fingerprint(other, s)).toBe(before2[s])
    }
  })

  test('une pièce du PC à soi change l’empreinte du PC seulement', () => {
    const p = prefs({ owned: { gpu: 'gpu-3060' } })
    expect(fingerprint(p, 'pc')).not.toBe(fingerprint(DEFAULT_PREFS, 'pc'))
    expect(fingerprint(p, 'peripheriques')).toBe(fingerprint(DEFAULT_PREFS, 'peripheriques'))
    const g = prefs({ owned: { ecran: 'x-ecran-27' } })
    expect(fingerprint(g, 'pc')).toBe(fingerprint(DEFAULT_PREFS, 'pc'))
    expect(fingerprint(g, 'peripheriques')).not.toBe(fingerprint(DEFAULT_PREFS, 'peripheriques'))
    expect(fingerprint(g, 'confort')).toBe(fingerprint(DEFAULT_PREFS, 'confort'))
  })

  test('un accessoire à soi ne change que l’empreinte de sa section', () => {
    // Une chaise à soi ne doit pas faire repayer les périphériques (400 crédits).
    const chair = prefs({ owned: { chaise: 'x-chaise' } })
    expect(fingerprint(chair, 'confort')).not.toBe(fingerprint(DEFAULT_PREFS, 'confort'))
    expect(fingerprint(chair, 'peripheriques')).toBe(fingerprint(DEFAULT_PREFS, 'peripheriques'))
    expect(fingerprint(chair, 'pc')).toBe(fingerprint(DEFAULT_PREFS, 'pc'))
    for (const [cat, section] of Object.entries(SECTION_OF) as [Category, Section][]) {
      const one = prefs({ owned: { [cat]: `x-${cat}` } })
      for (const s of SECTIONS) expect(fingerprint(one, s) === fingerprint(DEFAULT_PREFS, s), `${cat} dans ${s}`).toBe(s !== section)
    }
  })

  test('l’ordre des pièces ne change pas l’empreinte', () => {
    expect(fingerprint(prefs({ owned: { gpu: 'gpu-3060', psu: 'x-psu-650' } }), 'pc')).toBe(fingerprint(prefs({ owned: { psu: 'x-psu-650', gpu: 'gpu-3060' } }), 'pc'))
  })
})

describe('adresse et sauvegarde', () => {
  test('les pièces à soi font l’aller-retour', () => {
    const state = { ...DEFAULT_STATE, prefs: prefs({ owned: { gpu: 'gpu-3060', case: 'x-case-atx', ecran: 'x-ecran-27', souris: 'souris-g305' } }) }
    expect(decodeState(encodeState(state))).toEqual(state)
  })

  test('une pièce inconnue ou mal rangée est ignorée', () => {
    expect(decodeState('o=gpu:case-frame4000,psu:x-psu-123,nimp:x,ram:x-ram-ddr5-32').prefs.owned).toEqual({ ram: 'x-ram-ddr5-32' })
  })

  test('sans pièce à soi, l’adresse ne change pas', () => {
    expect(encodeState(DEFAULT_STATE)).not.toContain('o=')
  })
})

describe('pièces génériques', () => {
  test('chaque choix par défaut existe', () => {
    for (const key of OWNED_KEYS) expect(validOwned(key, OWNED_DEFAULT[key]), key).toBe(true)
  })

  test('une carte graphique générique reprend sa puce du catalogue et la plus grande longueur connue', () => {
    const g = ownedPart('gpu', 'x-gpu-rtx-5070-12')!
    const same = partsOf('gpu').filter((x) => x.chip === 'RTX 5070')
    expect(g.game).toBe(same[0]!.game)
    expect(g.length).toBe(Math.max(...same.map((x) => x.length)))
  })

  test.each([
    ['psu', 'alimentation 650 W', 'x-psu-650'],
    ['psu', 'alim 620w', 'x-psu-600'],
    ['gpu', 'carte graphique ~ RTX 3060 12 Go', 'x-gpu-rtx-3060-12'],
    ['gpu', 'rtx 5060 ti 16go', 'x-gpu-rtx-5060-ti-16'],
    ['gpu', 'RX 9070 XT', 'x-gpu-rx-9070-xt-16'],
    ['case', 'boîtier ATX', 'x-case-atx'],
    ['case', 'boitier micro-ATX', 'x-case-matx'],
    ['board', 'B550 micro ATX', 'x-board-am4-ddr4-matx'],
    ['board', 'carte mère B760 DDR5', 'x-board-lga1700-ddr5-atx'],
    ['cpu', 'Ryzen 7 7700X', 'x-cpu-am5'],
    ['cpu', 'Core i5-13400F', 'x-cpu-lga1700'],
    ['ram', '32 Go DDR4', 'x-ram-ddr4-32'],
    ['ssd', 'SSD 1 To', 'x-ssd-1000'],
    ['ssd', 'nvme 512 go', 'x-ssd-500'],
    ['cooler', 'watercooling 360', 'x-cooler-aio-360'],
    ['cooler', 'ventirad double tour', 'x-cooler-air2'],
    ['ecran', 'écran 27 pouces 4K', 'x-ecran-27-4k'],
    ['ecran', '34 ultrawide', 'x-ecran-34-uw'],
  ] as const)('%s « %s »', (key, text, id) => {
    expect(readGeneric(key, text)).toBe(id)
  })

  test('une description trop vague ne devine rien', () => {
    expect(readGeneric('psu', 'une alim')).toBeUndefined()
    expect(readGeneric('ram', '16 Go')).toBeUndefined()
    expect(readGeneric('gpu', 'une bonne carte')).toBeUndefined()
  })
})

describe('conseils', () => {
  test('une petite alimentation à soi qui bride un gros budget est signalée', () => {
    const tips = ownedLimits(prefs({ budget: 3000, owned: { psu: 'x-psu-450' } }))
    expect(tips[0]).toMatch(/^Ton alimentation de 450 W bride ta config : avec une alimentation d’au moins \d+ W, le même budget donnerait environ \d+ % de puissance en plus/)
  })

  test('rien à dire sans pièce qui bride', () => {
    expect(ownedLimits(prefs({ owned: { gpu: 'gpu-3060' } }))).toEqual([])
  })
})

describe('le magasin d’état', () => {
  test('cocher une pièce à soi retire le choix manuel de sa place et ajoute l’accessoire au setup', async () => {
    const { useWorkspace } = await import('../src/state/workspace')
    const s = () => useWorkspace.getState()
    s().setPart('gpu-5070-pny')
    expect(s().custom.gpu).toBe('gpu-5070-pny')
    s().setOwned('gpu', 'gpu-3060')
    expect(s().custom.gpu).toBeUndefined()
    expect(s().build.parts.gpu.id).toBe('gpu-3060')
    s().toggleCategory('webcam')
    s().toggleCategory('webcam')
    expect(s().categories).not.toContain('webcam')
    s().setOwned('webcam', 'x-webcam')
    expect(s().categories).toContain('webcam')
    expect(s().gear.lines.find((l) => l.category === 'webcam')?.owned).toBe(true)
    s().setOwned('gpu', undefined)
    expect(s().prefs.owned).toEqual({ webcam: 'x-webcam' })
    s().undo()
    expect(s().prefs.owned?.gpu).toBe('gpu-3060')
  })
})

describe('le budget avec une pièce générique', () => {
  // Une pièce générique n'a pas d'offre : comptée à l'infini, elle faisait sauter toutes les gardes du budget.
  for (const budget of [800, 1500, 3000]) {
    test.each(KINDS.map((k) => [k]))(`%s générique à ${budget} € : le reste tient dans le budget`, (kind) => {
      const build = customise({ ...DEFAULT_PREFS, budget, owned: { [kind]: OWNED_DEFAULT[kind] } }, {})
      expect(build.total).toBeLessThanOrEqual(budget)
      expect(build.lines.find((l) => l.part.kind === kind)?.owned).toBe(true)
    })
  }
})

describe('les préréglages', () => {
  test('appliquer un préréglage garde les pièces déjà à toi', async () => {
    const { PRESETS } = await import('../src/core/presets')
    const { useWorkspace } = await import('../src/state/workspace')
    const s = () => useWorkspace.getState()
    s().setOwned('gpu', 'gpu-3060')
    const preset = PRESETS[0]!
    s().applyPreset(preset.prefs)
    expect(s().prefs.owned?.gpu).toBe('gpu-3060')
    expect(s().prefs.budget).toBe(preset.prefs.budget)
    s().setOwned('gpu', undefined)
  })
})
