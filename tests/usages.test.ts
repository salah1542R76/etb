import { describe, expect, test } from 'vitest'
import { compose } from '../src/core/composer'
import { DEFAULT_PREFS, STORES, type Prefs } from '../src/core/model'
import { DEFAULT_STATE, decodeState, encodeState } from '../src/core/share'
import { parseWishes } from '../src/core/wishes'

const prefs = (p: Partial<Prefs>): Prefs => ({ ...DEFAULT_PREFS, stores: [...STORES], ...p })

describe('usage esport', () => {
  test('mise sur le processeur plus que le jeu normal, à budget égal', () => {
    const sport = compose(prefs({ budget: 1300, resolution: '1080p', usage: 'esport' })).parts
    const jeux = compose(prefs({ budget: 1300, resolution: '1080p', usage: 'jeux' })).parts
    expect(sport.cpu.game / sport.gpu.game).toBeGreaterThanOrEqual(jeux.cpu.game / jeux.gpu.game)
    expect(sport.cpu.game).toBeGreaterThanOrEqual(jeux.cpu.game)
  })
  test('tient dans le budget et reste compatible', () => {
    const build = compose(prefs({ budget: 1100, resolution: '1080p', usage: 'esport' }))
    expect(build.missing).toBe(0)
    expect(build.total).toBeLessThanOrEqual(1100)
  })
})

describe('usage rendu 3D', () => {
  test('préfère une carte à grosse mémoire et un processeur costaud à un PC de jeu', () => {
    const rendu = compose(prefs({ budget: 2400, usage: 'rendu3d', minRam: 32 })).parts
    expect(rendu.gpu.vram).toBeGreaterThanOrEqual(12)
    expect(rendu.cpu.work).toBeGreaterThanOrEqual(80)
  })
})

describe('lien et phrases', () => {
  test('les nouveaux usages survivent au partage par lien', () => {
    for (const usage of ['esport', 'rendu3d'] as const) {
      const back = decodeState(encodeState({ ...DEFAULT_STATE, prefs: prefs({ usage }) }))
      expect(back.prefs.usage).toBe(usage)
    }
  })
  test('« esport » et « compétitif » sont compris', () => {
    expect(parseWishes('un pc pour le cs2 en compétitif').prefs.usage).toBe('esport')
    expect(parseWishes('un pc esport à 1200 €').prefs.usage).toBe('esport')
  })
  test('les jeux de tous les jours restent des jeux', () => {
    expect(parseWishes('je joue à minecraft et fortnite').prefs.usage).toBe('jeux')
  })
})
