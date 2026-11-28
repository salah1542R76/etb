import { describe, expect, test } from 'vitest'
import { splitTotal } from '../src/core/budget'
import { compose } from '../src/core/composer'
import { DEFAULT_PREFS, STORES, type Prefs } from '../src/core/model'

const prefs = (p: Partial<Prefs>): Prefs => ({ ...DEFAULT_PREFS, stores: [...STORES], ...p })

/** Part du prix total que prend chaque pièce. */
const shares = (p: Partial<Prefs>) => {
  const b = compose(prefs(p))
  const share = (k: string) => b.lines.find((l) => l.part.kind === k)!.price / b.total
  return { b, gpu: share('gpu'), ram: share('ram'), cpu: share('cpu'), ssd: share('ssd') }
}

describe('répartition du budget du PC pour jouer', () => {
  test.each([800, 1000, 1300, 1600, 2000, 2500, 3000, 3500, 4500])('à %i €, rien ne dévore le budget', (budget) => {
    const s = shares({ budget, resolution: budget >= 2500 ? '4k' : '1440p' })
    expect(s.ram, 'mémoire').toBeLessThanOrEqual(0.26)
    expect(s.cpu, 'processeur').toBeLessThanOrEqual(0.32)
    // À 2000 €, rien de nettement plus fort que la RX 9070 XT ne rentre (la RTX 5080 dépasse) : le reste va au processeur et à la carte mère.
    expect(s.gpu, 'carte graphique').toBeGreaterThanOrEqual(budget === 2000 ? 0.36 : 0.38)
  })

  test('on ne paie pas 64 Go de mémoire pour jouer', () => {
    for (const budget of [2500, 3500, 5000]) expect(compose(prefs({ budget, resolution: '4k' })).parts.ram.gb, String(budget)).toBeLessThanOrEqual(32)
  })

  test('on prend 64 Go quand le travail le demande', () => {
    expect(compose(prefs({ budget: 4500, usage: 'creation', minRam: 64 })).parts.ram.gb).toBe(64)
  })

  test('à partir de 2500 €, 32 Go plutôt que 16 pour jouer', () => {
    expect(compose(prefs({ budget: 2500, resolution: '4k' })).parts.ram.gb).toBeGreaterThanOrEqual(32)
  })
})

describe('un budget total, réparti entre le PC et le reste', () => {
  test('la somme retombe sur le total, arrondie à 50 €', () => {
    for (const total of [600, 1200, 2000, 3150, 5000]) {
      const s = splitTotal(total, 'jeux', '1440p')
      expect(s.budget % 50).toBe(0)
      expect(s.budget + s.gearBudget).toBe(total)
    }
  })
  test('le PC prend la plus grande part, mais pas tout', () => {
    for (const total of [800, 1500, 3000, 6000]) {
      const s = splitTotal(total, 'jeux', '1440p')
      expect(s.budget).toBeGreaterThan(s.gearBudget)
      expect(s.gearBudget).toBeGreaterThanOrEqual(Math.min(250, total * 0.3))
    }
  })
  test('plus le budget grandit, plus le reste (bureau, chaise, écran) en prend', () => {
    const small = splitTotal(1000, 'jeux', '1440p')
    const big = splitTotal(6000, 'jeux', '1440p')
    expect(big.gearBudget / 6000).toBeGreaterThan(small.gearBudget / 1000)
  })
  test('la bureautique met moins dans le PC que le jeu', () => {
    expect(splitTotal(2000, 'bureau', '1080p').budget).toBeLessThan(splitTotal(2000, 'jeux', '1080p').budget)
  })
  test('un total absurde ne casse rien', () => {
    expect(splitTotal(0, 'jeux', '1440p')).toEqual({ budget: 0, gearBudget: 0 })
    const huge = splitTotal(1e9, 'jeux', '4k')
    expect(Number.isFinite(huge.budget + huge.gearBudget)).toBe(true)
  })
})
