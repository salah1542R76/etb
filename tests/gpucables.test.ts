import { describe, expect, it } from 'vitest'
import type { BuildParts, Kind, Part } from '../src/core/model'
import { PARTS } from '../src/core/parts'
import { PLUG, cardOf, gpuCables, gpuPlugs, plugAt, towerPlan, type V3 } from '../src/scene/layout'

const pick = <K extends Kind>(kind: K, test: (p: Extract<Part, { kind: K }>) => boolean = () => true) => {
  const found = PARTS.find((p) => p.kind === kind && test(p as Extract<Part, { kind: K }>))
  if (!found) throw new Error(`pas de ${kind} pour ce test`)
  return found as Extract<Part, { kind: K }>
}

const tower = (watts: number, compact: boolean): BuildParts => ({
  case: pick('case', (c) => (compact ? c.fits.length === 1 : c.fits.length > 1)),
  board: pick('board', (b) => b.size === (compact ? 'mATX' : 'ATX')),
  cpu: pick('cpu'),
  cooler: pick('cooler'),
  ram: pick('ram'),
  ssd: pick('ssd'),
  gpu: { ...pick('gpu', (g) => g.vendor === 'nvidia'), watts, length: 300 },
  psu: pick('psu'),
})

const inside = (p: V3, [lo, hi]: [V3, V3]) => p.every((v, a) => v > lo[a]! && v < hi[a]!)

describe('câbles de la carte graphique', () => {
  // 1, 2 et 4 prises selon la norme PCIe CEM : 75 W par le port, 150 W par prise.
  for (const [watts, plugs] of [
    [200, 1],
    [320, 2],
    [575, 4],
  ] as const)
    for (const compact of [false, true])
      it(`${plugs} prise(s), ${compact ? 'boîtier compact' : 'boîtier ATX'}`, () => {
        const parts = tower(watts, compact)
        const plan = towerPlan(parts)
        const cables = gpuCables(plan, parts.gpu)
        expect(gpuPlugs(watts)).toBe(plugs)
        expect(cables).toHaveLength(plugs)
        const [gx, gy, gz] = plan.base.gpu
        const card: [V3, V3] = [
          [gx + plan.box.gpu[0][0], gy + plan.box.gpu[0][1], gz + plan.box.gpu[0][2]],
          [gx + plan.box.gpu[1][0], gy + plan.box.gpu[1][1], gz + plan.box.gpu[1][2]],
        ]
        cables.forEach((path, i) => {
          const [px, py, pz] = plugAt(parts.gpu, i)
          const end = path.at(-1)!
          // Le bout du câble est dans la prise, juste sous son dessus.
          expect(end[0]).toBeCloseTo(gx + px)
          expect(end[2]).toBeCloseTo(gz + pz)
          expect(end[1]).toBeLessThan(gy + py + PLUG[1] / 2)
          expect(end[1]).toBeGreaterThan(gy + py - PLUG[1] / 2)
          // Avant de plonger dans la prise, le câble ne traverse pas la carte.
          for (const p of path.slice(0, -2)) expect(inside(p, card)).toBe(false)
          // La prise dépasse du circuit et de la plaque arrière, et de la tranche côté vitre.
          const { thick, reach } = cardOf(parts.gpu)
          expect(py + PLUG[1] / 2).toBeGreaterThan(thick / 2)
          expect(px - PLUG[0] / 2).toBeLessThan(-reach / 2 - 0.03)
        })
      })

  it('pas de câble pour une carte qui se contente du port (75 W ou moins)', () => {
    const parts = tower(70, false)
    expect(gpuCables(towerPlan(parts), parts.gpu)).toEqual([])
  })
})
