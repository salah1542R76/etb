import { afterEach, describe, expect, test, vi } from 'vitest'
import { offerFor, pickKey } from '../src/core/aipick'
import { useRemote } from '../src/state/remote'
import { useWorkspace } from '../src/state/workspace'

const ws = () => useWorkspace.getState()
const print = () => pickKey(ws().prefs)
/** Un PC proposé à l'IA qui n'est pas celui du site. */
const other = () => {
  const offer = offerFor(ws().prefs)!
  return offer.pairs.find((p) => p.cpu.id !== offer.base.parts.cpu.id || p.gpu.id !== offer.base.parts.gpu.id)!
}

describe('l’IA choisit par défaut', () => {
  afterEach(() => vi.unstubAllGlobals())

  test('son choix s’affiche sans pièce imposée dans l’adresse, et suit les réglages', () => {
    ws().setPrefs({ budget: 1300 })
    const site = ws().build.parts
    const pick = other()
    ws().setAiPick(print(), { cpu: pick.cpu.id, gpu: pick.gpu.id })
    expect([ws().build.parts.cpu.id, ws().build.parts.gpu.id]).toEqual([pick.cpu.id, pick.gpu.id])
    expect(ws().custom).toEqual({})
    expect(ws().build.missing).toBe(0)
    ws().setPrefs({ budget: 800 })
    expect(ws().build.missing).toBe(0)
    ws().setPrefs({ budget: 1300 })
    expect(ws().build.parts.gpu.id).toBe(pick.gpu.id)
    ws().setAiPick(print(), null)
    expect(ws().build.parts.gpu.id).toBe(site.gpu.id)
  }, 30_000)

  test('une demande de marque, de puce ou de refroidissement n’hérite pas d’un ancien choix de l’IA', () => {
    const base = ws().prefs
    for (const patch of [{ brands: { gpu: ['MSI'] } }, { avoidBrands: ['AMD'] }, { gpuChip: 'RTX 5070' }, { cooling: 'liquide' as const }]) expect(pickKey({ ...base, ...patch })).not.toBe(pickKey(base))
  })

  test('une pièce choisie à la main passe avant l’IA', () => {
    ws().setPrefs({ budget: 1600 })
    const pick = other()
    ws().setAiPick(print(), { cpu: pick.cpu.id, gpu: pick.gpu.id })
    ws().setPart('cpu-5600')
    expect(ws().build.parts.cpu.id).toBe('cpu-5600')
    ws().resetParts()
    expect(ws().build.parts.cpu.id).toBe(pick.cpu.id)
  }, 30_000)

  test('une config prête garde la config du site : ses images par seconde ont été annoncées pour elle', () => {
    ws().applyPreset({ budget: 1400 })
    expect(ws().aiPicks[print()]).toBeNull()
  })

  test('une seule demande par config, aucune avec des pièces imposées ; une panne laisse la config du site', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ error: 'quota' }), { status: 429 }))
    vi.stubGlobal('fetch', fetch)
    useRemote.setState({ chat: true })
    ws().resetParts()
    ws().setPrefs({ budget: 1750 })
    const site = ws().build.parts.gpu.id
    await useRemote.getState().autoPick()
    await useRemote.getState().autoPick()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(ws().build.parts.gpu.id).toBe(site)
    expect(useRemote.getState().picking).toBeUndefined()
    ws().setPrefs({ budget: 1850 })
    ws().setPart('cpu-5600')
    await useRemote.getState().autoPick()
    expect(fetch).toHaveBeenCalledTimes(1)
  }, 30_000)
})
