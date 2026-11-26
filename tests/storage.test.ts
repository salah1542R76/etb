import { describe, expect, test } from 'vitest'
import { GAMES, game } from '../src/core/games'
import { SYSTEM_GB, fill, usableGb } from '../src/core/storage'

describe('place utile d’un disque', () => {
  test('un disque de 1 To montre environ 931 Go à Windows', () => {
    expect(usableGb(1000)).toBe(931)
    expect(usableGb(500)).toBe(465)
    expect(usableGb(2000)).toBe(1862)
  })
})

describe('jauge de stockage', () => {
  test('un disque vide ne contient que Windows', () => {
    const f = fill(1000, [])
    expect(f.used).toBe(SYSTEM_GB)
    expect(f.free).toBe(usableGb(1000) - SYSTEM_GB)
    expect(f.over).toBe(false)
  })
  test('chaque jeu ajouté prend sa taille, rien de plus', () => {
    const one = fill(1000, ['cs2'])
    expect(one.used - SYSTEM_GB).toBe(game('cs2').size!.gb)
    const two = fill(1000, ['cs2', 'rdr2'])
    expect(two.used - SYSTEM_GB).toBe(game('cs2').size!.gb + game('rdr2').size!.gb)
  })
  test('un jeu ajouté deux fois ne compte qu’une fois', () => {
    expect(fill(1000, ['cs2', 'cs2']).used).toBe(fill(1000, ['cs2']).used)
  })
  test('un jeu inconnu est ignoré, pas fatal', () => {
    expect(fill(1000, ['nexiste-pas']).used).toBe(SYSTEM_GB)
  })
  test('500 Go se remplissent vite : quelques gros jeux débordent', () => {
    const big = ['rdr2', 'bg3', 'cod', 'starfield', 'cyberpunk']
    expect(fill(500, big).over).toBe(true)
    expect(fill(2000, big).over).toBe(false)
  })
  test('le pourcentage reste entre 0 et 100 même en cas de débordement', () => {
    const f = fill(500, ['rdr2', 'bg3', 'cod', 'starfield', 'cyberpunk'])
    expect(f.pct).toBeLessThanOrEqual(100)
    expect(f.pct).toBeGreaterThan(90)
    expect(f.missing).toBeGreaterThan(0)
  })
  test('presque plein ne dit jamais 100 % tant qu’il reste de la place', () => {
    const f = fill(500, ['rdr2', 'bg3', 'cyberpunk'])
    expect(f.over).toBe(false)
    expect(f.pct === 100).toBe(f.free === 0)
  })
  test('dit si un jeu de plus tient encore', () => {
    expect(fill(1000, []).fits(game('cs2'))).toBe(true)
    expect(fill(500, ['rdr2', 'bg3', 'cod']).fits(game('starfield'))).toBe(false)
  })
})

describe('catalogue de jeux', () => {
  test('chaque taille dit d’où elle vient', () => {
    for (const g of GAMES) {
      if (!g.size) continue
      expect(g.size.gb, g.id).toBeGreaterThan(0)
      expect(['officiel', 'approx'], g.id).toContain(g.size.basis)
      expect(g.size.source.length, g.id).toBeGreaterThan(3)
    }
  })
  test('les identifiants sont uniques', () => {
    expect(new Set(GAMES.map((g) => g.id)).size).toBe(GAMES.length)
  })
  test('GTA VI n’a pas de FPS inventés : pas de version PC', () => {
    const g6 = game('gta6')
    expect(g6.pc).toBe(false)
    expect(g6.anchors).toHaveLength(0)
  })
})
