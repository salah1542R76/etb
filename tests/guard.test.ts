import { describe, expect, test } from 'vitest'
import { createGuard } from '../server/guard'

describe('limite d’appels', () => {
  test('laisse passer jusqu’au plafond, puis refuse avec un délai', () => {
    let now = 0
    const guard = createGuard({ perIp: 3, windowMs: 60_000, daily: 100, now: () => now })
    expect([1, 2, 3].map(() => guard.take('a').ok)).toEqual([true, true, true])
    const refused = guard.take('a')
    expect(refused.ok).toBe(false)
    expect(refused.retryAfter).toBeGreaterThan(0)
    now = 60_001
    expect(guard.take('a').ok).toBe(true)
  })

  test('chaque visiteur a son compteur', () => {
    const guard = createGuard({ perIp: 1, windowMs: 60_000, daily: 100 })
    expect(guard.take('a').ok).toBe(true)
    expect(guard.take('b').ok).toBe(true)
    expect(guard.take('a').ok).toBe(false)
  })

  test('le plafond du jour protège la facture, puis se remet à zéro', () => {
    let now = Date.UTC(2026, 10, 25, 12)
    const guard = createGuard({ perIp: 100, windowMs: 1000, daily: 2, now: () => now })
    guard.take('a')
    guard.take('b')
    expect(guard.take('c')).toMatchObject({ ok: false, reason: 'jour' })
    now += 24 * 3600_000
    expect(guard.take('c').ok).toBe(true)
  })

  test('un appel refusé ne consomme pas le plafond du jour', () => {
    const guard = createGuard({ perIp: 1, windowMs: 60_000, daily: 2 })
    guard.take('a')
    for (let i = 0; i < 10; i++) guard.take('a')
    expect(guard.take('b').ok).toBe(true)
  })

  test('un plafond à zéro coupe Claude', () => {
    expect(createGuard({ perIp: 5, windowMs: 1000, daily: 0 }).take('a').ok).toBe(false)
  })

  test('le plafond du jour atteint, des adresses inventées ne remplissent pas la mémoire', () => {
    const guard = createGuard({ perIp: 1, windowMs: 3600_000, daily: 1 })
    guard.take('a')
    for (let i = 0; i < 5000; i++) guard.take(`faux-${i}`)
    expect(guard.size()).toBe(1)
  })

  test('la table des visiteurs a une taille maximale, même sans rien d’expiré', () => {
    const guard = createGuard({ perIp: 5, windowMs: 3600_000, daily: 1e9 })
    for (let i = 0; i < 25_000; i++) guard.take(`ip-${i}`)
    expect(guard.size()).toBeLessThanOrEqual(20_000)
  })

  test('une adresse énorme est coupée, donc deux adresses qui ne diffèrent qu’après ne comptent que pour une', () => {
    const guard = createGuard({ perIp: 1, windowMs: 60_000, daily: 100 })
    const long = 'x'.repeat(200)
    expect(guard.take(long + 'a').ok).toBe(true)
    expect(guard.take(long + 'b').ok).toBe(false)
  })

  test('la mémoire ne grossit pas sans fin', () => {
    let now = 0
    const guard = createGuard({ perIp: 1, windowMs: 1000, daily: 1e9, now: () => now })
    for (let i = 0; i < 20_000; i++) {
      now += 1
      guard.take(`ip-${i}`)
    }
    expect(guard.size()).toBeLessThan(6000)
  })
})
