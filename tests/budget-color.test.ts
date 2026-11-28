import { describe, expect, test } from 'vitest'
import { compose } from '../src/core/composer'
import { DEFAULT_PREFS } from '../src/core/model'
import { useWorkspace } from '../src/state/workspace'

describe('couleur demandée', () => {
  test.each([900, 1200, 1600, 2500])('%i € en blanc ou en noir : la carte graphique suit', (budget) => {
    for (const color of ['blanc', 'noir'] as const) {
      const look = compose({ ...DEFAULT_PREFS, budget, color }).parts.gpu.look
      expect([color, 'neutre']).toContain(look)
    }
  })
})

describe('budget revu à la baisse', () => {
  test('un processeur choisi avant ne reste pas dans un petit budget', () => {
    useWorkspace.getState().applyAdvice({ prefs: { budget: 3000 }, parts: ['cpu-9800x3d'], gear: [] })
    expect(useWorkspace.getState().build.parts.cpu.id).toBe('cpu-9800x3d')
    useWorkspace.getState().applyAdvice({ prefs: { budget: 300, usage: 'esport' }, parts: [], gear: [] })
    expect(useWorkspace.getState().build.parts.cpu.id).not.toBe('cpu-9800x3d')
    expect(useWorkspace.getState().build.total).toBeLessThan(450)
  })
})
