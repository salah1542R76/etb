import { describe, expect, test } from 'vitest'
import { alternatives, bestOffer, colorGaps, compose, customise, pin, swap, unmet } from '../src/core/composer'
import { issues } from '../src/core/compat'
import { DEFAULT_PREFS, KINDS, STORES, type Prefs, type Resolution, type Store } from '../src/core/model'
import { PARTS, part, partsOf } from '../src/core/parts'

const prefs = (over: Partial<Prefs> = {}): Prefs => ({ ...DEFAULT_PREFS, ...over })

describe('compose', () => {
  test.each([900, 1200, 1800, 2600, 4000])('reste sous %i €', (budget) => {
    const build = compose(prefs({ budget }))
    expect(build.total).toBeLessThanOrEqual(budget)
    expect(build.missing).toBe(0)
  })

  test('le total est la somme des lignes', () => {
    const build = compose(prefs({ budget: 1500 }))
    const sum = build.lines.reduce((n, line) => n + line.price, 0)
    expect(build.total).toBeCloseTo(sum, 2)
    expect(build.lines.map((l) => l.part.kind)).toEqual([...KINDS])
  })

  test('toujours compatible, quel que soit le mélange', () => {
    const stores: Store[][] = [['amazon'], ['leboncoin'], ['aliexpress'], ['amazon', 'leboncoin'], [...STORES]]
    for (const s of stores)
      for (const budget of [300, 700, 1100, 1700, 2500, 5000])
        for (const color of ['indifferent', 'blanc', 'noir'] as const)
          for (const usage of ['jeux', 'stream', 'creation', 'bureau', 'ia'] as const) {
            const build = compose(prefs({ budget, stores: s, color, usage }))
            expect(issues(build.parts), `${s} ${budget} ${color} ${usage}`).toEqual([])
          }
  })

  test('un magasin décoché ne fournit aucune pièce', () => {
    for (const store of STORES) {
      const build = compose(prefs({ budget: 1600, stores: [store] }))
      for (const line of build.lines) if (line.price > 0) expect(line.store).toBe(store)
    }
  })

  test('respecte la marque de carte graphique', () => {
    expect(compose(prefs({ budget: 1600, gpuBrand: 'nvidia' })).parts.gpu.vendor).toBe('nvidia')
    expect(compose(prefs({ budget: 1600, gpuBrand: 'amd' })).parts.gpu.vendor).toBe('amd')
  })

  test('respecte la marque de processeur', () => {
    expect(compose(prefs({ budget: 1600, cpuBrand: 'intel' })).parts.cpu.vendor).toBe('intel')
    expect(compose(prefs({ budget: 1600, cpuBrand: 'amd' })).parts.cpu.vendor).toBe('amd')
  })

  test('blanc donne un boîtier blanc et une majorité de pièces visibles blanches', () => {
    const { parts } = compose(prefs({ budget: 2200, color: 'blanc' }))
    expect(parts.case.look).toBe('blanc')
    const white = [parts.case, parts.gpu, parts.cooler, parts.board].filter((p) => p.look === 'blanc')
    expect(white.length).toBeGreaterThanOrEqual(3)
  })

  test('le wifi demandé est toujours là', () => {
    for (const budget of [1000, 1600, 2500])
      expect(compose(prefs({ budget, wifi: true })).parts.board.wifi).toBe(true)
  })

  test('mémoire et stockage minimum respectés', () => {
    const { parts } = compose(prefs({ budget: 3000, minRam: 32, minStorage: 2000 }))
    expect(parts.ram.gb).toBeGreaterThanOrEqual(32)
    expect(parts.ssd.gb).toBeGreaterThanOrEqual(2000)
  })

  test('un format compact prend une carte mère et un boîtier compacts', () => {
    const { parts } = compose(prefs({ budget: 1800, compact: true }))
    expect(parts.board.size).toBe('mATX')
    expect(parts.case.fits).toEqual(['mATX'])
  })

  test('plus de budget ne baisse jamais la puissance', () => {
    let last = 0
    for (let budget = 600; budget <= 5000; budget += 100) {
      const { power } = compose(prefs({ budget }))
      expect(power, `${budget} €`).toBeGreaterThanOrEqual(last - 1e-9)
      last = power
    }
  })

  test('budget impossible : la config la moins chère, avec le montant qui manque', () => {
    const build = compose(prefs({ budget: 150, stores: ['amazon'] }))
    expect(build.missing).toBeGreaterThan(0)
    expect(build.total).toBeCloseTo(150 + build.missing, 2)
    expect(issues(build.parts)).toEqual([])
  })

  test.each([Number.NaN, -50, 0, Number.POSITIVE_INFINITY])('budget absurde (%s) : réponse exploitable', (budget) => {
    const build = compose(prefs({ budget }))
    expect(Number.isFinite(build.total)).toBe(true)
    expect(build.lines).toHaveLength(8)
  })

  test('aucun magasin coché : traité comme les trois', () => {
    expect(compose(prefs({ budget: 1500, stores: [] })).lines).toHaveLength(8)
  })

  test('alimentation et SSD restent neufs tant qu’un magasin de neuf est coché', () => {
    const build = compose(prefs({ budget: 1500, stores: [...STORES] }))
    for (const line of build.lines)
      if (line.part.kind === 'psu' || line.part.kind === 'ssd') expect(line.store).not.toBe('leboncoin')
  })

  test('un PC de bureau ne gaspille pas le budget', () => {
    const build = compose(prefs({ budget: 3000, usage: 'bureau' }))
    expect(build.total).toBeLessThan(1500)
  })

  test('va vite', () => {
    const start = performance.now()
    for (let i = 0; i < 10; i++) compose(prefs({ budget: 1000 + i * 150, color: 'blanc' }))
    expect((performance.now() - start) / 10).toBeLessThan(120)
  })
})

describe('personnaliser', () => {
  const base = () => compose(prefs({ budget: 1800 }))

  test('les alternatives sont compatibles ou disent ce qu’elles changent', () => {
    const build = base()
    for (const kind of KINDS)
      for (const alt of alternatives(build, prefs({ budget: 1800 }), kind)) {
        expect(issues(alt.build.parts)).toEqual([])
        expect(alt.build.parts[kind].id).toBe(alt.part.id)
        expect(alt.delta).toBeCloseTo(alt.build.total - build.total, 2)
        if (alt.build.parts.board.id !== build.parts.board.id && kind !== 'board') expect(alt.alsoChanges).toContain('board')
      }
  })

  test('changer de plateforme répare le reste sans toucher à la carte graphique', () => {
    const build = base()
    const target = build.parts.cpu.socket === 'AM4' ? 'cpu-9800x3d' : 'cpu-5500'
    const next = swap(build, prefs({ budget: 1800 }), target)
    expect(next.parts.cpu.id).toBe(target)
    expect(issues(next.parts)).toEqual([])
    expect(next.parts.gpu.id).toBe(build.parts.gpu.id)
  })

  test('un identifiant inconnu ne change rien', () => {
    const build = base()
    expect(swap(build, prefs({ budget: 1800 }), 'nexiste-pas')).toEqual(build)
  })

  test('choisir une pièce vendue ailleurs que dans les magasins cochés est refusé', () => {
    const onlyAli = prefs({ budget: 1800, stores: ['aliexpress'] })
    const build = compose(onlyAli)
    const elsewhere = PARTS.find((p) => p.kind === 'gpu' && p.offers.amazon && !p.offers.aliexpress)!
    expect(swap(build, onlyAli, elsewhere.id)).toEqual(build)
  })
})

describe('processeur AliExpress, vendu sans boîte', () => {
  const p = prefs({ budget: 1000, stores: ['amazon', 'aliexpress'] })
  const boxed = (build: ReturnType<typeof compose>) => build.parts.cooler.type === 'fourni'
  const tray = (build: ReturnType<typeof compose>) => build.lines[0]!.store === 'aliexpress'

  test('jamais de refroidisseur « fourni » après un remplacement', () => {
    const base = swap(compose(p), p, 'cpu-5500', { 'cpu-5500': 'amazon' })
    for (const id of ['cpu-5500', 'cpu-5600', 'cpu-12400f']) {
      const next = swap(base, p, id, { [id]: 'aliexpress' })
      expect(tray(next) && boxed(next), id).toBe(false)
      expect(issues(next.parts)).toEqual([])
    }
  })

  test('changer le magasin du processeur ajoute un vrai refroidisseur', () => {
    const build = customise(p, { cpu: 'cpu-5500', cooler: 'cooler-stock' }, { 'cpu-5500': 'aliexpress' })
    expect(tray(build)).toBe(true)
    expect(boxed(build)).toBe(false)
  })
})

describe('ce qu’on clique est ce qu’on obtient', () => {
  const p = prefs()
  const click = (ids: string[]) => {
    let custom = {}
    let build = compose(p)
    for (const id of ids) {
      const preview = swap(build, p, id)
      custom = pin(build, p, id)
      build = customise(p, custom)
      expect(build.total, id).toBeCloseTo(preview.total, 2)
      expect(Object.values(build.parts).map((x) => x.id), id).toContain(id)
    }
    return build
  }

  test.each([
    [['case-forge-m100', 'gpu-5070-aero']],
    [['psu-cx550', 'gpu-5080-palit']],
    [['board-b550-tuf', 'cpu-9800x3d']],
    [['case-pano-m100-w', 'board-x870-ice']],
    [['cpu-5500', 'ram-vengeance-32-d5', 'cpu-285k']],
  ])('%s', (ids) => {
    const build = click(ids)
    expect(issues(build.parts)).toEqual([])
    expect(build.parts.gpu.id).not.toBe('gpu-none')
  })

  test('réparer ne retire jamais la carte graphique d’un PC de jeu', () => {
    for (const id of ['psu-cx550', 'case-forge-m100', 'cpu-9600x', 'board-a620']) {
      const build = swap(compose(prefs({ budget: 3000 })), prefs({ budget: 3000 }), id)
      expect(build.parts.gpu.vendor, id).not.toBe('integre')
    }
  })

  test('une petite alimentation garde la carte graphique gardée, quitte à changer le processeur', () => {
    const p = prefs({ budget: 1600, stores: ['amazon'] })
    const base = customise(p, { cpu: 'cpu-9800x3d', gpu: 'gpu-9070', board: 'board-b650-eagle', ram: 'ram-vengeance-16-d5' })
    expect(base.parts.gpu.id).toBe('gpu-9070')
    const next = swap(base, p, 'psu-cx550', {}, ['gpu'])
    expect(next.parts.psu.id).toBe('psu-cx550')
    expect(next.parts.gpu.id).toBe('gpu-9070')
    expect(issues(next.parts)).toEqual([])
  })

  test('un choix survit à un changement de budget', () => {
    const custom = pin(compose(p), p, 'cpu-9800x3d')
    expect(customise(prefs({ budget: 2200 }), custom).parts.cpu.id).toBe('cpu-9800x3d')
  })
})

describe('réglages impossibles', () => {
  test('ne sort pas des magasins cochés, même si la marque n’y existe pas', () => {
    for (const store of STORES)
      for (const cpuBrand of ['intel', 'amd'] as const)
        for (const gpuBrand of ['nvidia', 'amd', 'intel'] as const) {
          const build = compose(prefs({ budget: 1500, stores: [store], cpuBrand, gpuBrand, wifi: true, compact: true, minRam: 32 }))
          for (const line of build.lines) if (line.price > 0) expect(line.store, `${store} ${cpuBrand} ${gpuBrand} ${line.part.id}`).toBe(store)
        }
  })

  test('dit ce qui n’a pas pu être respecté', () => {
    const p = prefs({ budget: 1600, stores: ['amazon'], minRam: 64 })
    expect(unmet(compose(p).parts, p)).toContain('64 Go de mémoire')
    const q = prefs({ budget: 1500, stores: ['aliexpress'], gpuBrand: 'intel' })
    expect(unmet(compose(q).parts, q)).toContain('carte graphique Intel')
    expect(unmet(compose(prefs()).parts, prefs())).toEqual([])
  })
})

test('ouvrir une ligne reste rapide', () => {
  const build = compose(prefs())
  for (const kind of KINDS) {
    const start = performance.now()
    alternatives(build, prefs(), kind)
    expect(performance.now() - start, kind).toBeLessThan(150)
  }
})

describe('couleur demandée', () => {
  test('nomme les pièces visibles qui ne sont pas de la couleur voulue', () => {
    const build = compose(prefs({ budget: 1000, color: 'blanc', stores: ['amazon'] }))
    const off = colorGaps(build.parts, 'blanc')
    for (const kind of off) expect(build.parts[kind].look).not.toBe('blanc')
    for (const kind of ['case', 'gpu', 'cooler', 'board', 'ram'] as const) if (build.parts[kind].look === 'noir') expect(off).toContain(kind)
  })

  test('rien à signaler quand la couleur est indifférente', () => {
    expect(colorGaps(compose(prefs({ budget: 1500 })).parts, 'indifferent')).toEqual([])
  })
})

describe('bestOffer', () => {
  test('prend le magasin le moins cher parmi ceux cochés', () => {
    const cpu = part('cpu-7500f', 'cpu')
    const all = bestOffer(cpu, [...STORES])!
    const prices = STORES.flatMap((s) => (cpu.offers[s] ? [cpu.offers[s].price] : []))
    expect(all.price).toBe(Math.min(...prices))
    expect(bestOffer(cpu, ['amazon'])!.store).toBe('amazon')
  })

  test('respecte le choix de magasin de la personne', () => {
    const cpu = part('cpu-7500f', 'cpu')
    expect(bestOffer(cpu, [...STORES], 'amazon')!.store).toBe('amazon')
  })
})

describe('bons choix aux budgets courants', () => {
  const ALL: Store[] = [...STORES]
  const NEW: Store[] = ['amazon']
  const gpuAt = (budget: number, resolution: Resolution, stores: Store[]) => compose(prefs({ budget, resolution, stores })).parts.gpu

  test('le 4K prend une carte graphique au moins aussi forte que le 1080p, et plus forte quand le budget le permet', () => {
    for (const stores of [ALL, NEW])
      for (const budget of [1300, 1600, 2000, 3000]) {
        const uhd = gpuAt(budget, '4k', stores)
        const hd = gpuAt(budget, '1080p', stores)
        // En 4K, 8 Go de mémoire graphique brident : une carte un peu moins rapide mais à 16 Go y vaut mieux.
        expect(uhd.game >= hd.game || uhd.vram > hd.vram, `${stores} ${budget} : ${uhd.id} contre ${hd.id}`).toBe(true)
      }
    expect(gpuAt(2000, '4k', ALL).game).toBeGreaterThan(gpuAt(2000, '1080p', ALL).game)
  })

  test('jamais de version de luxe d’une même puce quand la couleur est indifférente', () => {
    for (const stores of [ALL, NEW])
      for (const resolution of ['1080p', '1440p', '4k'] as const)
        for (const budget of [3000, 4000, 10000]) {
          const { parts } = compose(prefs({ budget, resolution, stores }))
          expect(parts.gpu.id, `${stores} ${resolution} ${budget}`).not.toBe('gpu-5080-astral')
        }
  })

  test('un PC de bureau affiche l’image avec son processeur et reste sous 700 €', () => {
    for (const stores of [ALL, NEW])
      for (const budget of [1000, 3000]) {
        const build = compose(prefs({ budget, usage: 'bureau', stores, minStorage: 500 }))
        expect(build.parts.gpu.vendor, `${stores} ${budget}`).toBe('integre')
        expect(build.total, `${stores} ${budget}`).toBeLessThan(700)
      }
  })

  test('l’IA prend une carte de 24 Go dès 2000 €, occasion comprise', () => {
    expect(compose(prefs({ budget: 2000, usage: 'ia', stores: ALL })).parts.gpu.vram).toBeGreaterThanOrEqual(24)
  })

  test('la création a 32 Go de mémoire dès 1600 €', () => {
    for (const stores of [ALL, NEW]) expect(compose(prefs({ budget: 1600, usage: 'creation', stores })).parts.ram.gb, `${stores}`).toBeGreaterThanOrEqual(32)
  })

  test('un refroidissement liquide se prend neuf tant qu’un magasin de neuf est coché', () => {
    expect(bestOffer(part('cooler-a13-360', 'cooler'), ALL)!.store).not.toBe('leboncoin')
    expect(bestOffer(part('cooler-purerock3', 'cooler'), ALL)!.store).toBe('leboncoin')
  })
})

describe('gros budgets pour jouer', () => {
  const ALL: Store[] = [...STORES]
  const NEW: Store[] = ['amazon']
  const x3d = (id: string) => id.endsWith('x3d') || id.endsWith('x3d2')

  test('5000 € tous magasins, en 1440p et en 4K : au moins 90 % du budget sert', () => {
    for (const resolution of ['1440p', '4k'] as const) {
      const build = compose(prefs({ budget: 5000, resolution, stores: ALL }))
      expect(build.total, resolution).toBeGreaterThanOrEqual(4500)
      expect(build.total, resolution).toBeLessThanOrEqual(5000)
    }
  })

  // Plafond réel : la RTX 5090 neuve coûte 7899,90 € (Cowcotland, 21/11/2026). Sous 5000 €, rien de plus fort qu'une RTX 5080 ne se vend neuf :
  // le reste du budget part en confort (4 To, carte mère, alimentation), sans jamais retirer d'images.
  test('5000 € sur Amazon seul : la carte la plus forte qui tient, un X3D, et le surplus en confort', () => {
    for (const resolution of ['1080p', '1440p', '4k'] as const) {
      const build = compose(prefs({ budget: 5000, resolution, stores: NEW }))
      const gpuLine = build.lines.find((l) => l.part.kind === 'gpu')!
      const rest = build.total - gpuLine.price
      for (const g of partsOf('gpu')) {
        const offer = bestOffer(g, NEW)
        if (offer && g.game > build.parts.gpu.game) expect(offer.price, `${resolution} ${g.id}`).toBeGreaterThan(5000 - rest)
      }
      expect(x3d(build.parts.cpu.id), `${resolution} ${build.parts.cpu.id}`).toBe(true)
      expect(build.parts.ssd.gb, resolution).toBeGreaterThanOrEqual(4000)
      expect(build.total, resolution).toBeGreaterThan(3500)
    }
  })

  // Sous 1600 €, la DDR5 (300 € les 16 Go neufs) prendrait un cran de carte graphique : un X3D y ferait perdre des images.
  test('un X3D dès 1600 € tous magasins et 2000 € sur Amazon, en 1080p et 1440p', () => {
    for (const resolution of ['1080p', '1440p'] as const) {
      for (const budget of [1600, 2000, 2500, 3000, 4000, 5000]) expect(x3d(compose(prefs({ budget, resolution, stores: ALL })).parts.cpu.id), `tous ${resolution} ${budget}`).toBe(true)
      for (const budget of [2000, 2500, 3000, 4000, 5000]) expect(x3d(compose(prefs({ budget, resolution, stores: NEW })).parts.cpu.id), `amazon ${resolution} ${budget}`).toBe(true)
    }
  })

  test('pour jouer, pas de Ryzen 9 à 3000 € : huit cœurs X3D suffisent, l’argent va à la carte graphique', () => {
    for (const stores of [ALL, NEW])
      for (const resolution of ['1080p', '1440p', '4k'] as const)
        for (const budget of [2000, 2500, 3000]) {
          const { cpu } = compose(prefs({ budget, resolution, stores })).parts
          expect(cpu.name, `${stores} ${resolution} ${budget}`).not.toMatch(/Ryzen 9/)
        }
  })

  test('le stream prend seize cœurs X3D dès 3000 €', () => {
    for (const stores of [ALL, NEW]) {
      const { cpu } = compose(prefs({ budget: 3000, usage: 'stream', stores })).parts
      expect(cpu.cores, `${stores}`).toBe(16)
      expect(x3d(cpu.id), `${stores}`).toBe(true)
    }
  })

  test('jamais un quatre cœurs pour jouer', () => {
    for (const stores of [ALL, NEW])
      for (const usage of ['jeux', 'esport', 'stream'] as const)
        for (const budget of [600, 800, 1000, 1300, 1600])
          expect(compose(prefs({ budget, usage, stores })).parts.cpu.cores, `${stores} ${usage} ${budget}`).toBeGreaterThanOrEqual(6)
  })
})

describe('marques et modèles demandés', () => {
  test('une marque nommée pour une pièce est prise quand elle existe', () => {
    const build = compose(prefs({ budget: 1500, color: 'blanc', brands: { board: ['MSI'] } }))
    expect(build.parts.board.brand).toBe('MSI')
    expect(build.missing).toBe(0)
  })

  test('« MSI » sans pièce précise met du MSI dans la config', () => {
    const build = compose(prefs({ budget: 1500, color: 'blanc', brands: { all: ['MSI'] } }))
    expect(KINDS.filter((k) => build.parts[k].brand === 'MSI').length).toBeGreaterThanOrEqual(2)
  })

  test('une marque refusée disparaît', () => {
    const build = compose(prefs({ budget: 1500, avoidBrands: ['MSI', 'Corsair'] }))
    for (const k of KINDS) expect(['MSI', 'Corsair']).not.toContain(build.parts[k].brand)
  })

  test('la puce demandée est respectée, dans la marque demandée', () => {
    const build = compose(prefs({ budget: 1500, color: 'blanc', gpuChip: 'RTX 5070', gpuBrand: 'nvidia', brands: { gpu: ['Zotac'] } }))
    expect(build.parts.gpu.id).toBe('gpu-5070-zotac-w')
  })

  test('impossible dans le budget : la config reste dans le budget et le dit', () => {
    const p = prefs({ budget: 900, gpuChip: 'RTX 5090', gpuBrand: 'nvidia' })
    const build = compose(p)
    expect(build.missing).toBe(0)
    expect(unmet(build.parts, p)).toContain('RTX 5090')
    const q = prefs({ budget: 700, brands: { gpu: ['Asus'] } })
    const cheap = compose(q)
    if (cheap.parts.gpu.brand !== 'Asus') expect(unmet(cheap.parts, q)).toContain('carte graphique Asus')
  })
})

describe('refroidissement demandé', () => {
  test('watercooling demandé : la config en a un, sinon elle le dit', () => {
    for (const budget of [1000, 1600, 3000]) {
      const p = prefs({ budget, cooling: 'liquide' })
      const build = compose(p)
      if (build.parts.cooler.type !== 'aio') expect(unmet(build.parts, p), `${budget}`).toContain('refroidissement liquide')
      else expect(build.missing, `${budget}`).toBe(0)
    }
    expect(compose(prefs({ budget: 1600, cooling: 'liquide' })).parts.cooler.type).toBe('aio')
  })

  test('à air demandé : jamais de liquide', () => {
    expect(compose(prefs({ budget: 3000, cooling: 'air' })).parts.cooler.type).not.toBe('aio')
  })
})
