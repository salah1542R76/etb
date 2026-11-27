import { describe, expect, test } from 'vitest'
import { pickTier, shouldDraw } from '../src/scene/quality'

describe('niveau de rendu', () => {
  test('ordinateur : tout, à 60 images au repos', () => {
    expect(pickTier({ coarse: false, cores: 8, memory: 16, calm: false })).toEqual({ simple: false, effects: true, dpr: [1, 2], idleFps: 60 })
  })

  test('téléphone, petit processeur ou peu de mémoire : sans passes, 30 images au repos', () => {
    for (const d of [{ coarse: true, cores: 8 }, { coarse: false, cores: 4 }, { coarse: false, cores: 8, memory: 4 }]) {
      const t = pickTier({ ...d, calm: false })
      expect(t.simple).toBe(true)
      expect(t.effects).toBe(false)
      expect(t.dpr[1]).toBeLessThanOrEqual(1.5)
      expect(t.idleFps).toBe(30)
    }
  })

  test('mémoire inconnue (Safari) : ne compte pas', () => {
    expect(pickTier({ coarse: false, cores: 8, calm: false }).effects).toBe(true)
  })

  test('mouvement réduit : rien au repos', () => {
    expect(pickTier({ coarse: false, cores: 8, calm: true }).idleFps).toBe(0)
    expect(pickTier({ coarse: true, cores: 8, calm: true }).idleFps).toBe(0)
  })
})

describe('rythme des images', () => {
  test('pendant un geste : chaque battement', () => {
    expect(shouldDraw(1000, 999, 1500, 30)).toBe(true)
    expect(shouldDraw(1000, 999, 1500, 0)).toBe(true)
  })

  test('au repos : au rythme demandé, battement d’écran à 60 Hz compris', () => {
    expect(shouldDraw(1016.7, 1000, 0, 30)).toBe(false)
    expect(shouldDraw(1033.3, 1000, 0, 30)).toBe(true)
    expect(shouldDraw(1016.7, 1000, 0, 60)).toBe(true)
  })

  test('mouvement réduit au repos : aucune image', () => {
    expect(shouldDraw(99999, 0, 0, 0)).toBe(false)
  })
})
