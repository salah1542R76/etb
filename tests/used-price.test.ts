import { describe, expect, test } from 'vitest'
import { PARTS, RECENT_CPU, RECENT_GPU } from '../src/core/parts'

describe('occasion des pièces récentes', () => {
  test('aucun processeur récent n’a de prix d’occasion calculé', () => {
    const recent = PARTS.filter((p) => p.kind === 'cpu' && RECENT_CPU.test(p.name))
    expect(recent.map((p) => p.id)).toContain('cpu-9850x3d')
    for (const p of recent) expect([p.id, p.offers.leboncoin]).toEqual([p.id, undefined])
  })

  test('une carte récente ne garde que les prix d’occasion écrits', () => {
    const by = (id: string) => PARTS.find((p) => p.id === id)!
    expect(by('gpu-9070gre').offers.leboncoin).toBeUndefined()
    expect(by('gpu-9070xt').offers.leboncoin?.price).toBe(720)
  })

  test('les modèles plus anciens gardent leur estimation, et tout reste vendu quelque part', () => {
    expect(PARTS.find((p) => p.id === 'cpu-7800x3d')!.offers.leboncoin).toBeDefined()
    expect(RECENT_CPU.test('Ryzen 7 5800X')).toBe(false)
    expect(RECENT_GPU.test('RTX 3090')).toBe(false)
    for (const p of PARTS) expect([p.id, Object.keys(p.offers).length > 0]).toEqual([p.id, true])
  })
})
