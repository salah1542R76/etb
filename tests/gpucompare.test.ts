import { describe, expect, test } from 'vitest'
import { compose } from '../src/core/composer'
import { estimate } from '../src/core/fps'
import { findGame } from '../src/core/games'
import { BENCH_CPU, cardPrice, cards, compareCpu, compareFps, compareGames, findCards, nextUp, preselect, value } from '../src/core/gpucompare'
import { DEFAULT_PREFS, STORES } from '../src/core/model'
import { part, partsOf } from '../src/core/parts'

const parts = compose({ ...DEFAULT_PREFS, budget: 2400, stores: [...STORES] }).parts
const g = (id: string) => part(id, 'gpu')

describe('génération des puces', () => {
  test('les puces vérifiées ont leur génération', () => {
    expect(g('gpu-9070gre').arch).toBe('RDNA 4')
    expect(g('gpu-b570').arch).toBe('Battlemage')
    expect(g('gpu-5050').arch).toBe('Blackwell')
    expect(g('gpu-4070').arch).toBe('Ada Lovelace')
    expect(g('gpu-3080').arch).toBe('Ampere')
    expect(g('gpu-7900xtx').arch).toBe('RDNA 3')
  })
  test('toutes les cartes du catalogue en ont une, la puce intégrée non', () => {
    expect(cards().filter((c) => !c.arch).map((c) => c.id)).toEqual([])
    expect(g('gpu-none').arch).toBeUndefined()
  })
})

describe('choix des cartes', () => {
  test('la liste exclut la puce intégrée et va de la moins à la plus puissante', () => {
    const list = cards()
    expect(list.some((c) => c.vendor === 'integre')).toBe(false)
    expect(list.length).toBe(partsOf('gpu').length - 1)
    for (let i = 1; i < list.length; i++) expect(list[i]!.game).toBeGreaterThanOrEqual(list[i - 1]!.game)
  })
  test('la recherche réduit la liste', () => {
    const found = findCards('9070 xt')
    expect(found.length).toBeGreaterThan(0)
    expect(found.every((c) => c.chip.includes('9070'))).toBe(true)
    expect(findCards('').length).toBe(cards().length)
    expect(findCards('zzzz')).toEqual([])
  })
  test('la carte d’au-dessus est la moins chère des puces juste plus puissantes', () => {
    const up = nextUp(g('gpu-5070-pny'))
    expect(up.game).toBeGreaterThan(50)
    expect(cards().some((c) => c.game > 50 && c.game < up.game)).toBe(false)
    // Pour la plus puissante, on propose celle d'en dessous.
    expect(nextUp(g('gpu-5090')).game).toBeLessThan(100)
  })
  test('sans carte dédiée, on compare les deux premières du catalogue', () => {
    const [a, b] = preselect(g('gpu-none'))
    expect(a.vendor).not.toBe('integre')
    expect(b.game).toBeGreaterThan(a.game)
    expect(preselect(g('gpu-4060'))[0].id).toBe('gpu-4060')
  })
})

describe('prix', () => {
  test('neuf relevé, estimation ou occasion, comme dans le catalogue', () => {
    expect(cardPrice(g('gpu-5070ti'), ['amazon'])).toEqual({ price: 1349.99, store: 'amazon', label: 'neuf', outside: false })
    expect(cardPrice(g('gpu-b570'), ['amazon'])?.label).toBe('estimation')
    expect(cardPrice(g('gpu-3090'), ['leboncoin'])).toEqual({ price: 800, store: 'leboncoin', label: 'occasion', outside: false })
  })
  test('hors des magasins cochés, le prix vient d’ailleurs et le dit', () => {
    expect(cardPrice(g('gpu-3090'), ['amazon'])).toMatchObject({ store: 'leboncoin', outside: true })
  })
})

describe('images par seconde comparées', () => {
  const a = g('gpu-5060-ventus')
  const b = g('gpu-5070-pny')
  const cpu = part(BENCH_CPU, 'cpu')
  const rows = compareFps(parts, cpu, a, b, '1440p', 'eleve')

  test('les chiffres sont ceux de l’estimation du site, rien de plus', () => {
    for (const r of rows) {
      expect(r.a).toEqual(estimate(r.game, { ...parts, cpu, gpu: a }, '1440p', 'eleve'))
      expect(r.b).toEqual(estimate(r.game, { ...parts, cpu, gpu: b }, '1440p', 'eleve'))
    }
    expect(rows.some((r) => r.a && r.b)).toBe(true)
  })
  test('les jeux demandés passent en premier, GTA VI reste sans chiffre', () => {
    expect(compareGames().slice(0, 3).map((x) => x.id)).toEqual(['fortnite', 'cs2', 'valorant'])
    const gta6 = rows.find((r) => r.game.id === 'gta6')!
    expect(gta6.a).toBeUndefined()
    expect(gta6.b).toBeUndefined()
    expect(findGame('gta6')?.noData).toBeTruthy()
  })
  test('le rapport au prix ne compte que les jeux chiffrés pour les deux cartes', () => {
    const both = rows.filter((r) => r.a && r.b)
    const v = value(rows, 'b', 900)!
    expect(v.games).toBe(both.length)
    const fps = both.reduce((n, r) => n + r.b!.fps, 0) / both.length
    expect(v.fps).toBeCloseTo(fps)
    expect(v.perFps).toBeCloseTo(900 / fps)
    expect(v.per100).toBeCloseTo((fps / 900) * 100)
    expect(value(rows, 'a', undefined)?.perFps).toBeUndefined()
    expect(value([], 'a', 500)).toBeUndefined()
  })
})

test('processeur verrouillé : on prend celui des tests, pas celui du PC', () => {
  expect(compareCpu(parts, false)).toEqual({ cpu: part(BENCH_CPU, 'cpu'), own: false })
  expect(compareCpu(parts, true)).toEqual({ cpu: parts.cpu, own: true })
})
