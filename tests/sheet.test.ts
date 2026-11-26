import { describe, expect, test } from 'vitest'
import { FLICK, PEEK, follow, nearest, releaseSpeed, settle, sheetStops, sheetTakes } from '../src/ui/sheet'

describe('tiroir sur téléphone', () => {
  test('le plein suit la hauteur maxi du CSS', () => {
    // 412 x 760 : 760 - barre du haut 48 - onglets 52 - 8.
    expect(sheetStops(760, 652, false)).toEqual([PEEK, 319, 652])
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

describe('lâcher du tiroir', () => {
  const stops = [132, 319, 652]

  test('lent : l’arrêt le plus proche', () => {
    expect(settle(stops, 300, 0)).toBe(1)
    expect(settle(stops, 500, 0.2)).toBe(2)
    expect(settle(stops, 200, -FLICK)).toBe(0)
  })

  test('lancé vers le haut : l’arrêt suivant au-dessus, même tout près du départ', () => {
    expect(settle(stops, 140, 1.2)).toBe(1)
    expect(settle(stops, 330, 1.2)).toBe(2)
    expect(settle(stops, 652, 2)).toBe(2)
  })

  test('lancé vers le bas : l’arrêt suivant en dessous', () => {
    expect(settle(stops, 600, -1.2)).toBe(1)
    expect(settle(stops, 310, -1.2)).toBe(0)
    expect(settle(stops, 100, -2)).toBe(0)
  })

  test('un seul arrêt : toujours lui', () => {
    expect(settle([132], 400, 3)).toBe(0)
    expect(settle([132], 50, -3)).toBe(0)
  })

  test('suit le doigt, résiste sous le replié, bloque au plein', () => {
    expect(follow(stops, 400)).toBe(400)
    expect(follow(stops, 900)).toBe(652)
    expect(follow(stops, 32)).toBe(102)
  })
})

describe('glissé commencé dans le contenu', () => {
  test('vers le bas : le tiroir seulement si la liste est en haut', () => {
    expect(sheetTakes(0, 10, true, false)).toBe(true)
    expect(sheetTakes(0, 10, false, false)).toBe(false)
  })

  test('vers le haut : le tiroir monte d’abord, la liste défile une fois en grand', () => {
    expect(sheetTakes(1, -10, false, false)).toBe(true)
    expect(sheetTakes(0, -10, true, true)).toBe(false)
  })

  test('horizontal : jamais le tiroir (carrousel, curseur)', () => {
    expect(sheetTakes(10, 4, true, false)).toBe(false)
    expect(sheetTakes(-6, -6, true, false)).toBe(false)
  })

  test('vitesse au lâcher : un doigt immobile avant de lâcher ne lance pas', () => {
    // 288 px vers le bas en 50 ms : lancer si on lâche aussitôt.
    const trail: [number, number][] = [[100, 1000], [244, 1025], [388, 1050]]
    expect(releaseSpeed(trail, 1052)).toBeLessThan(-FLICK)
    // Même geste, puis 500 ms immobile : plus aucun point récent.
    expect(releaseSpeed(trail, 1550)).toBe(0)
    // Dernier point trop vieux même si d'autres sont dans la fenêtre.
    expect(releaseSpeed(trail, 1115)).toBe(0)
    expect(releaseSpeed([[100, 1000]], 1001)).toBe(0)
  })
})
