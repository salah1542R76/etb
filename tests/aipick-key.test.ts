import { expect, test } from 'vitest'
import { configKey } from '../src/state/remote'
import { useWorkspace } from '../src/state/workspace'

test('le résultat de l’IA reste affiché quand on change d’écran : la config n’a pas changé', () => {
  useWorkspace.getState().applyPick('cpu-9800x3d', 'gpu-7900xtx')
  const keys = (['besoin', 'pc', 'setup'] as const).map((step) => (useWorkspace.getState().setStep(step), configKey()))
  expect(new Set(keys).size).toBe(1)
  useWorkspace.getState().setPrefs({ budget: 1234 })
  expect(configKey()).not.toBe(keys[0])
})
