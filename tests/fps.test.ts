import { describe, expect, test } from 'vitest'
import { compose } from '../src/core/composer'
import { estimate, verdict } from '../src/core/fps'
import type { Anchor, Game } from '../src/core/games'
import { DEFAULT_PREFS, STORES, type BuildParts, type Prefs } from '../src/core/model'
import { part } from '../src/core/parts'

const src = { name: 'Banc d’essai fictif', url: 'https://exemple.test', date: '01/01/2026' }

/** Un jeu inventé pour les tests : on ne teste que la mécanique, pas des chiffres de vrais jeux. */
const fake = (anchors: Anchor[], extra: Partial<Game> = {}): Game => ({
  id: 'fictif',
  name: 'Jeu fictif',
  genre: 'aventure',
  scene: 'city',
  accent: '#fff',
  pc: true,
  load: '',
  anchors,
  ...extra,
})

const at = (gpu: string, res: Anchor['res'], quality: Anchor['quality'], fps: number): Anchor => ({ gpu, res, quality, fps, cpu: 'Ryzen 7 9800X3D', source: src })

const build = (p: Partial<Prefs>): BuildParts => compose({ ...DEFAULT_PREFS, stores: [...STORES], ...p }).parts
const withGpu = (parts: BuildParts, id: string): BuildParts => ({ ...parts, gpu: part(id, 'gpu') })

const base = build({ budget: 2400 })

describe('estimation des images par seconde', () => {
  const g = fake([at('gpu-5070-pny', '1440p', 'ultra', 100)])

  test('sur la carte mesurée, même réglage : on retrouve la mesure', () => {
    const e = estimate(g, withGpu(base, 'gpu-5070-pny'), '1440p', 'ultra')!
    expect(e.fps).toBeGreaterThan(90)
    expect(e.fps).toBeLessThan(105)
    expect(e.basis).toBe('proche')
  })

  test('une carte plus faible donne moins, une plus forte donne plus', () => {
    const weak = estimate(g, withGpu(base, 'gpu-4060'), '1440p', 'ultra')!
    const strong = estimate(g, withGpu(base, 'gpu-5080-palit'), '1440p', 'ultra')!
    expect(weak.fps).toBeLessThan(100)
    expect(strong.fps).toBeGreaterThan(100)
    expect(weak.basis).toBe('estime')
  })

  test('une résolution plus haute coûte des images, une plus basse en rend', () => {
    const p = withGpu(base, 'gpu-5070-pny')
    const k4 = estimate(g, p, '4k', 'ultra')!.fps
    const k1 = estimate(g, p, '1080p', 'ultra')!.fps
    const k2 = estimate(g, p, '1440p', 'ultra')!.fps
    expect(k4).toBeLessThan(k2)
    expect(k2).toBeLessThan(k1)
  })

  test('baisser la qualité fait gagner des images, dans l’ordre', () => {
    const p = withGpu(base, 'gpu-5070-pny')
    const fps = (['ultra', 'eleve', 'moyen', 'bas'] as const).map((q) => estimate(g, p, '1440p', q)!.fps)
    for (let i = 1; i < fps.length; i++) expect(fps[i]).toBeGreaterThan(fps[i - 1]!)
  })

  test('donne une fourchette honnête autour du chiffre', () => {
    const e = estimate(g, withGpu(base, 'gpu-4060'), '1440p', 'ultra')!
    expect(e.low).toBeLessThan(e.fps)
    expect(e.high).toBeGreaterThan(e.fps)
  })

  test('sans mesure qui le montre, une carte à 8 Go n’est pas pénalisée', () => {
    const only16 = fake([at('gpu-5060ti-16', '4k', 'ultra', 50)])
    const eight = estimate(only16, withGpu(base, 'gpu-5060ti-8'), '4k', 'ultra')!.fps
    expect(eight / 50).toBeGreaterThan(0.9)
  })

  test('quand les mesures montrent les cartes à 8 Go qui décrochent, une carte à 8 Go suit les cartes à 8 Go', () => {
    const anchors = [at('gpu-4060', '4k', 'ultra', 20), at('gpu-5060-ventus', '4k', 'ultra', 22), at('gpu-9060-16', '4k', 'ultra', 40), at('gpu-5070ti', '4k', 'ultra', 70)]
    const split = fake(anchors, { vram8: true })
    expect(estimate(split, withGpu(base, 'gpu-5060ti-8'), '4k', 'ultra')!.fps).toBeLessThan(30)
    expect(estimate(split, withGpu(base, 'gpu-5060ti-16'), '4k', 'ultra')!.fps).toBeGreaterThan(35)
    // Sans le drapeau, les cartes à 8 Go suivent la courbe commune.
    expect(estimate(fake(anchors), withGpu(base, 'gpu-5060ti-8'), '4k', 'ultra')!.fps).toBeGreaterThan(30)
  })

  test('deux sources ne se mélangent jamais dans une même courbe', () => {
    const other = { ...src, name: 'Autre banc', url: 'https://autre.test' }
    const mixed = fake([at('gpu-5060-ventus', '1440p', 'ultra', 100), at('gpu-5070ti', '1440p', 'ultra', 200), { ...at('gpu-5070-pny', '1440p', 'ultra', 50), source: other }])
    const e = estimate(mixed, withGpu(base, 'gpu-9070'), '1440p', 'ultra')!
    expect(e.anchor.source.url).toBe(src.url)
    expect(e.fps).toBeGreaterThan(140)
    // La carte mesurée par l'autre banc garde sa propre mesure.
    expect(estimate(mixed, withGpu(base, 'gpu-5070-aero'), '1440p', 'ultra')!.fps).toBe(50)
  })

  test('une mesure qui bute sur le processeur ne sert pas à placer les autres cartes, elle les borne', () => {
    const g2 = fake([at('gpu-5060-ventus', '1080p', 'bas', 150), { ...at('gpu-5070ti', '1080p', 'bas', 200), cpuBound: true }], { genre: 'esport' })
    const top = estimate(g2, withGpu(base, 'gpu-5090'), '1080p', 'bas')!
    expect(top.fps).toBe(200)
    expect(top.limit).toBe('processeur')
    expect(top.estimatedCap).toBe(true)
    const mid = estimate(g2, withGpu(base, 'gpu-5060ti-16'), '1080p', 'bas')!
    expect(mid.limit).toBe('carte')
  })

  test('une carte voisine testée à la place n’est jamais présentée comme la même carte', () => {
    const g2 = fake([{ ...at('gpu-5060ti-16', '1080p', 'ultra', 90), proxy: 'RTX 5060 Ti (8 ou 16 Go, non précisé)' }])
    const e = estimate(g2, withGpu(base, 'gpu-5060ti-16'), '1080p', 'ultra')!
    expect(e.fps).toBe(90)
    expect(e.basis).toBe('estime')
  })
})

describe('fourchette', () => {
  const g = fake([at('gpu-5070-pny', '1440p', 'ultra', 100)])
  test('plus la carte est loin de la mesure, plus la fourchette est large', () => {
    const near = estimate(g, withGpu(base, 'gpu-5070-pny'), '1440p', 'ultra')!
    const far = estimate(g, withGpu(base, 'gpu-3060'), '1440p', 'ultra')!
    expect((far.high - far.low) / far.fps).toBeGreaterThan((near.high - near.low) / near.fps)
  })
  test('une mesure de 2019 est moins sûre qu’une de 2026', () => {
    const old = fake([{ ...at('gpu-5070-pny', '1440p', 'ultra', 100), source: { ...src, date: '09/12/2019' } }])
    const a = estimate(old, withGpu(base, 'gpu-5070-pny'), '1440p', 'ultra')!
    const b = estimate(g, withGpu(base, 'gpu-5070-pny'), '1440p', 'ultra')!
    expect(a.high - a.low).toBeGreaterThan(b.high - b.low)
  })
})

describe('plafonds', () => {
  test('le plafond propre au jeu est respecté même sur une carte énorme', () => {
    const capped = fake([at('gpu-5070-pny', '1080p', 'ultra', 200)], { fpsCap: 60 })
    const e = estimate(capped, withGpu(base, 'gpu-5090'), '1080p', 'bas')!
    expect(e.fps).toBeLessThanOrEqual(60)
    expect(e.limit).toBe('plafond')
  })

  test('un jeu limité par le processeur ne profite pas d’une plus grosse carte', () => {
    const cpuBound = fake([at('gpu-5070-pny', '1080p', 'bas', 300)], { genre: 'esport', cpuCap: { fps: 320, cpu: 'cpu-9800x3d' } })
    const weakCpu = { ...withGpu(base, 'gpu-5090'), cpu: part('cpu-5600', 'cpu') }
    const strongCpu = { ...withGpu(base, 'gpu-5090'), cpu: part('cpu-9800x3d', 'cpu') }
    const a = estimate(cpuBound, weakCpu, '1080p', 'bas')!
    const b = estimate(cpuBound, strongCpu, '1080p', 'bas')!
    expect(a.fps).toBeLessThan(b.fps)
    expect(a.limit).toBe('processeur')
  })

  test('sans carte dédiée, le résultat est très bas mais défini', () => {
    const e = estimate(fake([at('gpu-5070-pny', '1080p', 'ultra', 100)]), { ...base, gpu: part('gpu-none', 'gpu') }, '1080p', 'ultra')
    expect(e === undefined || e.fps < 40).toBe(true)
  })
})

describe('jeux sans mesure', () => {
  test('pas de mesure, pas de chiffre', () => {
    expect(estimate(fake([]), base, '1080p', 'ultra')).toBeUndefined()
  })
  test('un jeu qui n’existe pas sur PC n’a pas de chiffre', () => {
    expect(estimate(fake([at('gpu-5070-pny', '1080p', 'ultra', 100)], { pc: false }), base, '1080p', 'ultra')).toBeUndefined()
  })
})

describe('verdict', () => {
  test.each([[240, 'Très fluide'], [144, 'Très fluide'], [90, 'Fluide'], [60, 'Fluide'], [45, 'Jouable'], [30, 'Jouable'], [29, 'Saccadé'], [8, 'Saccadé']])('%i images par seconde : %s', (fps, label) => {
    expect(verdict(fps).label).toBe(label)
  })
})

describe('mesures réelles du catalogue', () => {
  test('chaque mesure cite sa source et vise une vraie carte du catalogue', async () => {
    const { GAMES } = await import('../src/core/games')
    for (const g of GAMES)
      for (const a of g.anchors) {
        expect(part(a.gpu, 'gpu').id, `${g.id} ${a.gpu}`).toBe(a.gpu)
        expect(a.fps, `${g.id} ${a.gpu}`).toBeGreaterThan(0)
        expect(a.source.url, g.id).toMatch(/^https:\/\//)
        expect(a.source.date.length, g.id).toBeGreaterThan(3)
      }
  })
  test('un jeu marqué sans données ne porte aucune mesure', async () => {
    const { GAMES } = await import('../src/core/games')
    for (const g of GAMES.filter((x) => x.noData)) expect(g.anchors, g.id).toHaveLength(0)
  })
  test('les chiffres publiés se retrouvent sur la carte mesurée', async () => {
    const { game } = await import('../src/core/games')
    const e = estimate(game('cyberpunk'), withGpu(build({ budget: 2400 }), 'gpu-5060-ventus'), '1440p', 'ultra')!
    expect(e.fps).toBeGreaterThan(62)
    expect(e.fps).toBeLessThan(74)
    expect(e.basis).toBe('proche')
  })
  test('Cyberpunk : plus la carte est forte, plus il y a d’images, en 4K ultra', async () => {
    const { game } = await import('../src/core/games')
    const ids = ['gpu-3060', 'gpu-4060', 'gpu-5060ti-16', 'gpu-9070xt', 'gpu-5080-palit', 'gpu-5090']
    const fps = ids.map((id) => estimate(game('cyberpunk'), withGpu(build({ budget: 2400 }), id), '4k', 'ultra')!.fps)
    for (let i = 1; i < fps.length; i++) expect(fps[i]!).toBeGreaterThanOrEqual(fps[i - 1]!)
  })
  test('Elden Ring ne dépasse jamais 60', async () => {
    const { game } = await import('../src/core/games')
    for (const id of ['gpu-3060', 'gpu-5090'])
      for (const q of ['bas', 'ultra'] as const) expect(estimate(game('eldenring'), withGpu(build({ budget: 2400 }), id), '1080p', q)!.fps).toBeLessThanOrEqual(60)
  })
  test('GTA VI n’a aucun chiffre : pas de version PC', async () => {
    const { game } = await import('../src/core/games')
    expect(estimate(game('gta6'), base, '1080p', 'ultra')).toBeUndefined()
  })
  test('chaque jeu de la liste a des mesures, ou dit pourquoi il n’en a pas', async () => {
    const { GAMES } = await import('../src/core/games')
    for (const g of GAMES.filter((x) => x.inFpsList)) expect(g.anchors.length > 0 || !!g.noData, g.id).toBe(true)
  })
  test('un jeu mesuré sur une seule carte le dit à la personne', async () => {
    const { GAMES } = await import('../src/core/games')
    for (const g of GAMES.filter((x) => x.anchors.length > 0)) {
      const cards = new Set(g.anchors.map((a) => a.gpu))
      if (cards.size <= 1 || g.anchors.every((a) => Number(a.source.date.slice(-4)) <= 2022)) expect(g.caveat, g.id).toBeTruthy()
    }
  })
  test('les jeux ajoutés donnent des chiffres plausibles sur un PC milieu de gamme', async () => {
    const { game } = await import('../src/core/games')
    const mid = withGpu(build({ budget: 1500 }), 'gpu-5060ti-16')
    for (const [id, lo, hi] of [['fortnite', 60, 300], ['apex', 100, 330], ['rocketleague', 150, 250], ['bf6', 90, 170], ['arcraiders', 100, 170], ['bo7', 140, 260], ['mhwilds', 50, 110]] as const) {
      const e = estimate(game(id), mid, '1080p', 'eleve')
      expect(e, id).toBeDefined()
      expect(e!.fps, id).toBeGreaterThanOrEqual(lo)
      expect(e!.fps, id).toBeLessThanOrEqual(hi)
    }
  })
})

describe('défauts trouvés à la relecture', () => {
  test('sous le plafond du jeu, la fourchette ne dépasse pas le plafond', async () => {
    const { game } = await import('../src/core/games')
    const e = estimate(game('eldenring'), withGpu(base, 'gpu-5090'), '1080p', 'ultra')!
    expect(e.high).toBeLessThanOrEqual(60)
    expect(e.low).toBeLessThanOrEqual(e.fps)
  })

  test('même carte, même réglage, même processeur que la mesure : on retrouve la mesure, sans plafond compté deux fois', async () => {
    const { game } = await import('../src/core/games')
    const top = { ...withGpu(base, 'gpu-5070ti'), cpu: part('cpu-9800x3d', 'cpu') }
    const e = estimate(game('cyberpunk'), top, '1080p', 'ultra')!
    expect(e.fps).toBeGreaterThan(190)
    expect(e.fps).toBeLessThan(205)
    const gta = estimate(game('gta5'), { ...withGpu(base, 'gpu-5060-ventus'), cpu: part('cpu-9800x3d', 'cpu') }, '1080p', 'ultra')!
    expect(gta.fps).toBeGreaterThan(165)
    expect(gta.fps).toBeLessThan(176)
  })

  test('trop loin de toute mesure : pas de chiffre plutôt qu’un chiffre inventé', () => {
    const old = fake([at('gpu-1660s', '1080p', 'ultra', 33)])
    expect(estimate(old, withGpu(base, 'gpu-5090'), '1080p', 'bas')).toBeUndefined()
    expect(estimate(old, withGpu(base, 'gpu-6600'), '1080p', 'ultra')).toBeDefined()
  })

  test('une carte plus forte ne fait jamais moins d’images, pour chaque jeu mesuré', async () => {
    const { GAMES } = await import('../src/core/games')
    const { partsOf } = await import('../src/core/parts')
    const cards = partsOf('gpu').filter((g) => g.vendor !== 'integre').sort((a, b) => a.game - b.game)
    // Les cartes de même mémoire entre elles ; une carte qui a sa propre mesure garde le chiffre publié, même s'il contredit l'ordre.
    for (const vram of new Set(cards.map((c) => c.vram)))
      for (const g of GAMES.filter((x) => x.anchors.length > 0))
        for (const res of ['1080p', '1440p', '4k'] as const)
          for (const q of ['bas', 'moyen', 'eleve', 'ultra'] as const) {
            let last = 0
            for (const c of cards.filter((x) => x.vram === vram)) {
              const e = estimate(g, withGpu(base, c.id), res, q)
              if (!e) continue
              const own = part(e.anchor.gpu, 'gpu')
              if (own.chip === c.chip && own.vram === c.vram) continue
              expect(e.fps, `${g.id} ${c.id} ${res} ${q}`).toBeGreaterThanOrEqual(last)
              last = e.fps
            }
          }
  })

  test('aucun chiffre absurde : jamais au-delà du plafond du processeur, ni de trois fois la meilleure mesure publiée', async () => {
    const { GAMES } = await import('../src/core/games')
    const { partsOf } = await import('../src/core/parts')
    for (const g of GAMES.filter((x) => x.anchors.length > 0)) {
      const ceiling = g.cpuCap?.fps ?? 3 * Math.max(...g.anchors.map((a) => a.fps))
      for (const c of partsOf('gpu')) {
        const e = estimate(g, withGpu(base, c.id), '1080p', 'bas')
        if (e) {
          expect(e.fps, `${g.id} ${c.id}`).toBeLessThanOrEqual(ceiling)
          expect(Number.isFinite(e.fps) && e.fps > 0).toBe(true)
        }
      }
    }
  })
})

describe('mesures réelles : ce que l’audit a relevé', () => {
  test('la mesure publiée sur la même carte revient telle quelle, à chaque résolution', async () => {
    const { game } = await import('../src/core/games')
    const p = withGpu(base, 'gpu-5070ti')
    for (const [res, fps] of [['1080p', 199], ['1440p', 130], ['4k', 57]] as const) {
      const e = estimate(game('cyberpunk'), p, res, 'ultra')!
      expect(e.fps, res).toBe(fps)
      expect(e.basis, res).toBe('proche')
    }
    expect(estimate(game('cod'), p, '1080p', 'ultra')!.fps).toBe(168)
    // Une variante blanche de la même puce reprend la même mesure.
    expect(estimate(game('cyberpunk'), withGpu(base, 'gpu-5070ti-aero'), '1440p', 'ultra')!.fps).toBe(130)
  })

  test('quand le processeur limite, même la plus grosse carte a un chiffre', async () => {
    const { game } = await import('../src/core/games')
    const slow = { ...withGpu(base, 'gpu-5090'), cpu: part('cpu-5600', 'cpu') }
    for (const id of ['cs2', 'fortnite', 'bf6', 'mhwilds'])
      for (const q of ['bas', 'moyen'] as const) expect(estimate(game(id), slow, '1080p', q), `${id} ${q}`).toBeDefined()
    expect(estimate(game('cs2'), slow, '1080p', 'bas')!.limit).toBe('processeur')
  })

  test('dès qu’une carte bute sur le processeur, toutes les cartes plus fortes ont un chiffre', async () => {
    const { GAMES } = await import('../src/core/games')
    const { partsOf } = await import('../src/core/parts')
    const cards = partsOf('gpu').filter((g) => g.vendor !== 'integre').sort((a, b) => a.game - b.game)
    for (const cpu of ['cpu-5600', 'cpu-9800x3d'])
      for (const g of GAMES.filter((x) => x.anchors.length > 0))
        for (const res of ['1080p', '1440p'] as const)
          for (const q of ['bas', 'moyen', 'eleve', 'ultra'] as const) {
            let capped = false
            for (const c of cards) {
              const e = estimate(g, { ...withGpu(base, c.id), cpu: part(cpu, 'cpu') }, res, q)
              if (capped) expect(e, `${g.id} ${c.id} ${res} ${q} ${cpu}`).toBeDefined()
              if (e?.limit === 'processeur') capped = true
            }
          }
  })

  test('une mesure faite sur une carte voisine n’est jamais « proche »', async () => {
    const { GAMES } = await import('../src/core/games')
    for (const g of GAMES)
      for (const a of g.anchors.filter((x) => x.proxy)) {
        const e = estimate(g, withGpu(base, a.gpu), a.res, a.quality)
        expect(e?.basis ?? 'estime', `${g.id} ${a.gpu} ${a.res} ${a.quality}`).toBe('estime')
      }
  })

  test('les nouveaux jeux retrouvent les chiffres publiés par Notebookcheck', async () => {
    const { game } = await import('../src/core/games')
    const arc = estimate(game('arcraiders'), withGpu(base, 'gpu-9070'), '1440p', 'ultra')!
    expect(arc.fps).toBe(84)
    expect(arc.basis).toBe('proche')
    expect(estimate(game('bf6'), withGpu(base, 'gpu-9060-16'), '1080p', 'ultra')!.fps).toBe(86)
    expect(estimate(game('bf6'), withGpu(base, 'gpu-b580'), '1440p', 'ultra')!.fps).toBe(49)
    expect(estimate(game('bo7'), withGpu(base, 'gpu-5060-ventus'), '1080p', 'moyen')!.fps).toBe(165)
    expect(estimate(game('mhwilds'), withGpu(base, 'gpu-5060-ventus'), '1080p', 'ultra')!.fps).toBe(43)
  })

  test('une carte sans mesure tombe entre ses voisines mesurées', async () => {
    const { game } = await import('../src/core/games')
    // RX 9060 XT 8 Go (puissance 33) entre RTX 5060 (32 : 82,3) et RTX 5060 Ti (36 : 96,6) en Battlefield 6, 1080p Overkill.
    const e = estimate(game('bf6'), withGpu(base, 'gpu-9060-8'), '1080p', 'ultra')!
    expect(e.fps).toBeGreaterThanOrEqual(80)
    expect(e.fps).toBeLessThanOrEqual(100)
    expect(e.basis).toBe('estime')
  })

  test('Minecraft, Valorant et Warzone : pas de chiffre sans mesure comparable, et la raison est dite', async () => {
    const { game } = await import('../src/core/games')
    for (const id of ['minecraft', 'valorant', 'warzone']) {
      expect(estimate(game(id), base, '1080p', 'moyen'), id).toBeUndefined()
      expect(game(id).noData, id).toBeTruthy()
    }
  })

  test('l’upscaling et une limite de processeur estimée sont signalés', async () => {
    const { game } = await import('../src/core/games')
    const p = withGpu(base, 'gpu-4070')
    expect(estimate(game('fortnite'), p, '1440p', 'eleve')!.upscaled).toBe(true)
    expect(estimate(game('cyberpunk'), p, '1440p', 'ultra')!.upscaled).toBe(false)
    const slow = { ...withGpu(base, 'gpu-5090'), cpu: part('cpu-5600', 'cpu') }
    expect(estimate(game('fortnite'), slow, '1080p', 'bas')!.estimatedCap).toBe(true)
    expect(estimate(game('cs2'), slow, '1080p', 'bas')!.estimatedCap).toBe(false)
  })

  test('une limite de processeur sans source est marquée comme ordre de grandeur', async () => {
    const { GAMES } = await import('../src/core/games')
    for (const g of GAMES.filter((x) => x.cpuCap)) expect(!!g.cpuCap!.source || !!g.cpuCap!.estimate, g.id).toBe(true)
  })
})

describe('ordre entre les réglages', () => {
  test('sur la même carte, un réglage plus exigeant ou une résolution plus haute ne donne jamais plus d’images', async () => {
    const { GAMES } = await import('../src/core/games')
    const { partsOf } = await import('../src/core/parts')
    const resList = ['1080p', '1440p', '4k'] as const
    const qList = ['bas', 'moyen', 'eleve', 'ultra'] as const
    for (const cpu of ['cpu-9800x3d', 'cpu-4500'])
      for (const g of GAMES.filter((x) => x.anchors.length > 0))
        for (const c of partsOf('gpu').filter((x) => x.vendor !== 'integre')) {
          const p = { ...withGpu(base, c.id), cpu: part(cpu, 'cpu') }
          const fps = resList.map((r) => qList.map((q) => estimate(g, p, r, q)?.fps))
          for (let i = 0; i < resList.length; i++)
            for (let j = 0; j < qList.length; j++) {
              const v = fps[i]![j]
              if (v === undefined) continue
              const tag = `${g.id} ${c.id} ${cpu} ${resList[i]} ${qList[j]}`
              if (j > 0 && fps[i]![j - 1] !== undefined) expect(fps[i]![j - 1]!, tag).toBeGreaterThanOrEqual(v)
              if (i > 0 && fps[i - 1]![j] !== undefined) expect(fps[i - 1]![j]!, tag).toBeGreaterThanOrEqual(v)
            }
        }
  })

  test('une mesure publiée que le processeur fait baisser n’est plus présentée comme la mesure', async () => {
    const { game } = await import('../src/core/games')
    const slow = { ...withGpu(base, 'gpu-7800xt'), cpu: part('cpu-4500', 'cpu') }
    const e = estimate(game('cs2'), slow, '1080p', 'eleve')!
    expect(e.limit).toBe('processeur')
    expect(e.fps).toBeLessThan(e.anchor.fps)
    expect(e.basis).toBe('estime')
  })
})
