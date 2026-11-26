import { describe, expect, test } from 'vitest'
import { DEFAULT_PREFS } from '../src/core/model'
import { DEFAULT_STATE, decodeState, encodeState, type SharedState } from '../src/core/share'

const state: SharedState = {
  ...DEFAULT_STATE,
  step: 'setup',
  prefs: { ...DEFAULT_PREFS, budget: 2200, gearBudget: 1400, color: 'blanc', gpuBrand: 'nvidia', stores: ['amazon', 'aliexpress'], wifi: true, minRam: 32 },
  custom: { cpu: 'cpu-9800x3d' },
  categories: ['ecran', 'souris', 'lampe'],
  gearCustom: { souris: 'souris-g305' },
  caps: { souris: 40 },
  choice: { 'cpu-9800x3d': 'leboncoin' },
}

describe('partage par l’adresse', () => {
  test('aller-retour sans perte', () => {
    expect(decodeState(encodeState(state))).toEqual(state)
  })

  test('sans setup reste sans setup, et pas de doublon', () => {
    expect(decodeState(encodeState({ ...DEFAULT_STATE, categories: [] })).categories).toEqual([])
    expect(decodeState('g=ecran,ecran,souris').categories).toEqual(['ecran', 'souris'])
  })

  test('l’état par défaut donne une adresse courte', () => {
    expect(encodeState(DEFAULT_STATE).length).toBeLessThan(20)
  })

  test.each([
    '',
    '?b=abc&gb=-5&u=nimporte&s=zzz&p=cpu:rien,xx&g=foo&gc=souris:abc&v=nulle',
    '?b=99999999&p=cpu:gpu-5090&gp=ecran:souris-g305',
    '%E0%A4%A&&&=',
  ])('une adresse abîmée ne casse rien : %s', (query) => {
    const decoded = decodeState(query)
    expect(decoded.prefs.budget).toBeGreaterThan(0)
    expect(decoded.prefs.budget).toBeLessThanOrEqual(20000)
    expect(decoded.prefs.stores.length).toBeGreaterThan(0)
    expect(decoded.custom).toEqual({})
    expect(decoded.gearCustom).toEqual({})
  })
})
