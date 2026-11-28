import { describe, expect, test } from 'vitest'
import { compose } from '../src/core/composer'
import { compareCpuFps, comparePcFps, cpus, cpuTestGpu, findCpus, preselectCpu, presetPc } from '../src/core/gpucompare'
import { DEFAULT_PREFS } from '../src/core/model'
import { part } from '../src/core/parts'
import { PRESETS } from '../src/core/presets'

const parts = compose(DEFAULT_PREFS).parts

describe('comparer des processeurs', () => {
  test('la liste va du plus lent au plus rapide, et la recherche la réduit', () => {
    const list = cpus()
    expect(list.every((p, i) => !i || list[i - 1]!.game <= p.game)).toBe(true)
    expect(findCpus('9800X3D').map((p) => p.id)).toContain('cpu-9800x3d')
    for (const p of list) expect(preselectCpu(p)[1].id).not.toBe(p.id)
  })

  test('seuls les jeux où le processeur change quelque chose sont listés', () => {
    const gpu = part('gpu-5080-palit', 'gpu')
    const same = compareCpuFps(parts, gpu, part('cpu-9800x3d', 'cpu'), part('cpu-9800x3d', 'cpu'), '1080p', 'bas')
    expect(same.rows).toEqual([])
    expect(same.counted).toBeGreaterThan(0)
    const far = compareCpuFps(parts, gpu, part('cpu-4500', 'cpu'), part('cpu-9800x3d', 'cpu'), '1080p', 'bas')
    expect(far.rows.length).toBeGreaterThan(0)
    for (const r of far.rows) expect(r.b!.fps).toBeGreaterThan(r.a!.fps)
  })

  test('sans carte dédiée, les estimations prennent une vraie carte', () => {
    expect(cpuTestGpu(part('gpu-none', 'gpu')).vendor).not.toBe('integre')
  })
})

describe('comparer des PC', () => {
  test('chaque config prête donne un PC chiffrable', () => {
    for (const preset of PRESETS) expect(presetPc(preset, undefined).total, preset.id).toBeGreaterThan(0)
    const rows = comparePcFps(parts, presetPc(PRESETS.find((p) => p.id === 'qhd')!, undefined).parts, '1440p', 'ultra')
    expect(rows.some((r) => r.a && r.b)).toBe(true)
  })
})
