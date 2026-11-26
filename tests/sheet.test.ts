import { describe, expect, test } from 'vitest'
import { PEEK, nearest, nextStop, sheetStops } from '../src/ui/sheet'

describe('tiroir sur téléphone', () => {
  test('le plein suit la hauteur maxi du CSS, le cycle revient au replié', () => {
    // 412 x 760 : 760 - barre du haut 48 - onglets 52 - 8.
    const stops = sheetStops(760, 652, false)
    expect(stops).toEqual([PEEK, 319, 652])
    expect(nextStop(stops, 319)).toBe(652)
    expect(nextStop(stops, 652)).toBe(PEEK)
    expect(nextStop(stops, 640)).toBe(PEEK)
  })

  test('la visite démarre plus bas', () => {
    expect(sheetStops(600, 492, true)[1]).toBe(204)
  })

  test('petit écran : pas de doublon ni d’arrêt au-delà du maxi', () => {
    expect(sheetStops(300, 120, false)).toEqual([PEEK])
    const stops = sheetStops(400, 200, false)
    expect(stops).toEqual([PEEK, 168, 200])
    expect(Math.max(...stops)).toBeLessThanOrEqual(200)
  })

  test('relâché après un glissé : l’arrêt le plus proche', () => {
    expect(nearest([132, 252, 492], 300)).toBe(252)
    expect(nearest([132, 252, 492], 400)).toBe(492)
  })
})
