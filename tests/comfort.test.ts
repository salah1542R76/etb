import { describe, expect, test, vi } from 'vitest'
import { compose, unmet } from '../src/core/composer'
import { issues } from '../src/core/compat'
import { yearlyPower } from '../src/core/lessons'
import { DEFAULT_PREFS } from '../src/core/model'
import { PRESETS } from '../src/core/presets'
import { isDark, readComfort } from '../src/state/comfort'
import { SOUNDS, type SoundName } from '../src/state/sound'

describe('apparence', () => {
  test('auto suit le système, le choix de la personne gagne', () => {
    expect(isDark('auto', true)).toBe(true)
    expect(isDark('auto', false)).toBe(false)
    expect(isDark('clair', true)).toBe(false)
    expect(isDark('sombre', false)).toBe(true)
  })

  test.each([null, '', '{', '[]', '{"theme":"fluo","sound":"oui","room":4}'])('réglages abîmés : valeurs par défaut (%s)', (raw) => {
    expect(readComfort(raw)).toEqual({ theme: 'auto', sound: true, room: 'clair' })
  })

  test('relit ce qui a été choisi', () => {
    expect(readComfort('{"theme":"sombre","sound":false,"room":"foret"}')).toEqual({ theme: 'sombre', sound: false, room: 'foret' })
  })
})

describe('sons', () => {
  test('tous courts et doux', () => {
    expect(SOUNDS.purr.length).toBeGreaterThan(5)
    for (const name of Object.keys(SOUNDS) as SoundName[])
      for (const tone of SOUNDS[name]) {
        expect(tone.at + tone.length, name).toBeLessThanOrEqual(0.7)
        expect(tone.gain, name).toBeLessThanOrEqual(0.16)
        expect(tone.from, name).toBeGreaterThan(60)
      }
  })
})

describe('configs prêtes', () => {
  test.each(PRESETS.map((p) => [p.label, p] as const))('%s tient dans son budget et respecte ses promesses', (_label, preset) => {
    const prefs = { ...DEFAULT_PREFS, ...preset.prefs }
    const build = compose(prefs)
    expect(build.missing).toBe(0)
    expect(issues(build.parts)).toEqual([])
    expect(unmet(build.parts, prefs)).toEqual([])
  })
})

test('l’électricité par an monte avec la carte graphique et reste plausible', () => {
  const small = yearlyPower(compose({ ...DEFAULT_PREFS, budget: 900 }).parts)
  const big = yearlyPower(compose({ ...DEFAULT_PREFS, budget: 4000, stores: ['amazon'] }).parts)
  expect(big).toBeGreaterThan(small)
  expect(small).toBeGreaterThan(10)
  expect(big).toBeLessThan(250)
})

describe('annuler et rétablir', () => {
  const load = async () => {
    vi.resetModules()
    const { useWorkspace } = await import('../src/state/workspace')
    return () => useWorkspace.getState()
  }

  test('revient sur un choix, puis le remet', async () => {
    const s = await load()
    s().setPrefs({ color: 'blanc' })
    s().setPrefs({ gpuBrand: 'nvidia' })
    s().undo()
    expect(s().prefs).toMatchObject({ color: 'blanc', gpuBrand: 'indifferent' })
    s().undo()
    expect(s().prefs.color).toBe('indifferent')
    s().redo()
    s().redo()
    expect(s().prefs).toMatchObject({ color: 'blanc', gpuBrand: 'nvidia' })
  })

  test('un glissement de curseur compte pour un seul pas', async () => {
    const s = await load()
    const start = s().prefs.budget
    for (let b = 1000; b <= 2000; b += 50) s().setPrefs({ budget: b })
    s().undo()
    expect(s().prefs.budget).toBe(start)
  })

  test('changer d’étape ne s’annule pas, et un nouveau choix efface le futur', async () => {
    const s = await load()
    s().setPrefs({ color: 'noir' })
    s().setStep('pc')
    s().undo()
    expect(s().step).toBe('pc')
    s().setPrefs({ wifi: true })
    s().redo()
    expect(s().prefs).toMatchObject({ color: 'indifferent', wifi: true })
  })

  test('annuler à vide ne casse rien', async () => {
    const s = await load()
    const before = s().build
    s().undo()
    s().redo()
    expect(s().build).toEqual(before)
  })
})
