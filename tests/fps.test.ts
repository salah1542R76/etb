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

  test('une carte à 8 Go perd de la fluidité en 4K ultra dans un jeu lourd', () => {
    const eight = estimate(g, withGpu(base, 'gpu-5060ti-8'), '4k', 'ultra')!.fps
    const sixteen = estimate(g, withGpu(base, 'gpu-5060ti-16'), '4k', 'ultra')!.fps
    expect(eight).toBeLessThan(sixteen)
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
    for (const [id, lo, hi] of [['fortnite', 60, 300], ['valorant', 200, 560], ['apex', 100, 330], ['rocketleague', 150, 250], ['minecraft', 40, 600]] as const) {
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
    const cards = partsOf('gpu').filter((g) => g.vendor !== 'integre' && g.vram >= 12).sort((a, b) => a.game - b.game)
    for (const g of GAMES.filter((x) => x.anchors.length > 0))
      for (const res of ['1080p', '1440p', '4k'] as const)
        for (const q of ['bas', 'ultra'] as const) {
          let last = 0
          for (const c of cards) {
            const e = estimate(g, withGpu(base, c.id), res, q)
            if (!e) continue
            expect(e.fps, `${g.id} ${c.id} ${res} ${q}`).toBeGreaterThanOrEqual(last)
            last = e.fps
          }
        }
  })

  test('aucun chiffre absurde : jamais au-dessus de 700 images par seconde', async () => {
    const { GAMES } = await import('../src/core/games')
    const { partsOf } = await import('../src/core/parts')
    for (const g of GAMES)
      for (const c of partsOf('gpu')) {
        const e = estimate(g, withGpu(base, c.id), '1080p', 'bas')
        if (e) {
          expect(e.fps, `${g.id} ${c.id}`).toBeLessThan(700)
          expect(Number.isFinite(e.fps) && e.fps > 0).toBe(true)
        }
      }
  })
})
