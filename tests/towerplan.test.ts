import { describe, expect, it } from 'vitest'
import type { BuildParts, Kind, Part } from '../src/core/model'
import { PARTS } from '../src/core/parts'
import { along, explodedFrame, posedBox, poseOf, pulledAt, routeOf, showTurn, spreadBoxes, towerPlan, type TowerPlan, type V3 } from '../src/scene/layout'

type Box = [V3, V3]

const pick = <K extends Kind>(kind: K, test: (p: Extract<Part, { kind: K }>) => boolean = () => true) => {
  const found = PARTS.find((p) => p.kind === kind && test(p as Extract<Part, { kind: K }>))
  if (!found) throw new Error(`pas de ${kind} pour ce test`)
  return found as Extract<Part, { kind: K }>
}

/** Une tour par combinaison : boîtier, refroidissement, longueur de carte graphique. */
function builds(): { name: string; parts: BuildParts }[] {
  const cases = { ATX: pick('case', (c) => c.fits.length > 1), compact: pick('case', (c) => c.fits.length === 1) }
  const coolers = {
    ventirad: pick('cooler', (c) => c.type === 'air' && !c.dual),
    'double tour': pick('cooler', (c) => c.type === 'air' && !!c.dual && c.height >= 160),
    'liquide 240': pick('cooler', (c) => c.type === 'aio' && c.rad === 240),
    'liquide 280': pick('cooler', (c) => c.type === 'aio' && c.rad === 280),
    'liquide 360': pick('cooler', (c) => c.type === 'aio' && c.rad === 360),
    fourni: pick('cooler', (c) => c.type === 'fourni'),
  }
  const gpu = pick('gpu', (g) => g.vendor === 'nvidia' && g.watts >= 280)
  const list: { name: string; parts: BuildParts }[] = []
  for (const [caseName, kase] of Object.entries(cases))
    for (const [coolerName, cooler] of Object.entries(coolers))
      for (const length of [240, 350])
        for (const sticks of [2, 4] as const)
          list.push({
            name: `${caseName}, ${coolerName}, carte de ${length} mm, ${sticks} barrettes`,
            parts: {
              case: kase,
              board: pick('board', (b) => b.size === (caseName === 'ATX' ? 'ATX' : 'mATX')),
              cpu: pick('cpu'),
              cooler,
              ram: { ...pick('ram'), sticks },
              ssd: pick('ssd'),
              gpu: { ...gpu, length },
              psu: pick('psu', (p) => !p.modular),
            },
          })
  return list
}

/** Parois du boîtier, flanc vitré retiré. */
function walls(plan: TowerPlan): [string, Box][] {
  const { W, H, D, tray, shroud } = plan
  const T = 0.07
  return [
    ['socle', [[-W / 2, 0, -D / 2], [W / 2, T, D / 2]]],
    ['toit', [[-W / 2, H - T, -D / 2], [W / 2, H, D / 2]]],
    ['dos', [[-W / 2, 0, -D / 2], [W / 2, H, -D / 2 + 0.065]]],
    ['façade', [[-W / 2, 0, D / 2 - 0.05], [W / 2, H, D / 2 + 0.05]]],
    ['côté plein', [[W / 2 - T, 0, -D / 2], [W / 2, H, D / 2]]],
    ['fond technique', [[tray + 0.065, 0.1, -D / 2 + 0.1], [tray + 0.115, H - 0.1, D / 2 - 0.14]]],
    ['cache alimentation', [[-W / 2 + 0.13, shroud - 0.005, -D / 2 + 0.1], [W / 2 - 0.17, shroud + 0.045, D / 2 - 0.1]]],
  ]
}

const EPS = 0.004
const overlaps = ([a0, a1]: Box, [b0, b1]: Box) => [0, 1, 2].every((i) => a0[i]! < b1[i]! - EPS && b0[i]! < a1[i]! - EPS)
const placed = (plan: TowerPlan, kind: Kind, at: V3, scale: number, turn: V3): Box => {
  const [lo, hi] = posedBox(plan.box[kind], scale, turn)
  return [lo.map((v, i) => v + at[i]!) as V3, hi.map((v, i) => v + at[i]!) as V3]
}
const hits = (plan: TowerPlan, box: Box) => walls(plan).filter(([, w]) => overlaps(box, w)).map(([name]) => name)
const mixV = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

const MOVING: Kind[] = ['cpu', 'cooler', 'ram', 'ssd', 'gpu', 'psu']

/** Parcourt un trajet comme le fait la scène, avec la pose qui ne change que dehors. */
function walk(plan: TowerPlan, kind: Kind, from: V3, to: V3, pose0: { scale: number; turn: V3 }, pose1: { scale: number; turn: V3 }, leave: boolean) {
  const path = routeOf(from, to, plan.clear[kind], leave)
  const posing = pose1.scale !== 1 || pose1.turn.some((v) => v !== 0)
  const problems: string[] = []
  for (let i = 0; i <= 50; i++) {
    const t = i / 50
    const w = poseOf(path, t, posing)
    const box = placed(plan, kind, along(path, t), pose0.scale + (pose1.scale - pose0.scale) * w, mixV(pose0.turn, pose1.turn, w))
    const hit = hits(plan, box)
    if (hit.length) problems.push(`t=${t.toFixed(2)} : ${hit.join(', ')}`)
  }
  return problems
}

const REST = { scale: 1, turn: [0, 0, 0] as V3 }

describe('trajets des pièces', () => {
  it('va droit quand tout se passe dehors', () => {
    expect(routeOf([-3, 1, 1], [-2.5, 2, 0], -1.5)).toEqual([
      [-3, 1, 1],
      [-2.5, 2, 0],
    ])
  })
  it('sort par le flanc ouvert avant de monter ou de reculer', () => {
    expect(routeOf([0.6, 3, -1], [-2.2, 4, -3], -1.3)).toEqual([
      [0.6, 3, -1],
      [-1.3, 3, -1],
      [-1.3, 4, -3],
      [-2.2, 4, -3],
    ])
  })
  it('ne fait pas de détour pour une place restée dedans', () => {
    expect(routeOf([0.6, 3, -1], [-0.7, 3.5, -1.4], -1.3, false)).toEqual([
      [0.6, 3, -1],
      [-0.7, 3, -1],
      [-0.7, 3.5, -1.4],
    ])
  })
  it('glisse en ligne droite quand seule la profondeur vers la vitre change', () => {
    expect(routeOf([0.6, 3, -1], [-2, 3, -1], -1.3)).toHaveLength(2)
  })
  it('commence au départ, finit à l’arrivée, et ne grandit que sur le dernier tronçon', () => {
    const path = routeOf([0.6, 3, -1], [-2.2, 4, -3], -1.3)
    expect(along(path, 0)).toEqual([0.6, 3, -1])
    expect(along(path, 1)).toEqual([-2.2, 4, -3])
    expect(poseOf(path, 0.5, true)).toBe(0)
    expect(poseOf(path, 1, true)).toBe(1)
    expect(poseOf(path, 0.5, false)).toBe(1)
  })
})

describe.each(builds())('$name', ({ parts }) => {
  const plan = towerPlan(parts)
  const kinds = MOVING.filter((k) => k !== 'gpu' || plan.discrete)

  it('chaque pièce mise en avant reste hors des parois', () => {
    for (const kind of kinds) expect(hits(plan, placed(plan, kind, pulledAt(plan, kind), 1, showTurn(kind))), kind).toEqual([])
  })

  it('les pièces étalées ne se touchent pas et restent hors du boîtier', () => {
    const boxes = kinds.map((kind) => [kind, placed(plan, kind, plan.spread[kind].at, plan.spread[kind].scale, plan.spread[kind].turn ?? [0, 0, 0])] as const)
    for (const [kind, box] of boxes) {
      expect(overlaps(box, plan.box.case), `${kind} dans le boîtier`).toBe(false)
      for (const [other, b] of boxes) if (other !== kind) expect(overlaps(box, b), `${kind} et ${other}`).toBe(false)
    }
  })

  it('aucune pièce ne traverse une paroi en sortant ou en rentrant', () => {
    for (const kind of kinds) {
      const s = plan.spread[kind]
      const away = { scale: s.scale, turn: s.turn ?? ([0, 0, 0] as V3) }
      expect(walk(plan, kind, plan.base[kind], s.at, REST, away, true), `${kind} vers la vue éclatée`).toEqual([])
      expect(walk(plan, kind, s.at, plan.base[kind], away, REST, true), `${kind} depuis la vue éclatée`).toEqual([])
      const shown = { scale: 1, turn: showTurn(kind) }
      expect(walk(plan, kind, plan.base[kind], pulledAt(plan, kind), REST, shown, false), `${kind} mise en avant`).toEqual([])
      expect(walk(plan, kind, pulledAt(plan, kind), plan.base[kind], shown, REST, false), `${kind} remise en place`).toEqual([])
    }
  })

  it('le cadre de la vue éclatée contient toutes les pièces', () => {
    const { target, span } = explodedFrame(plan)
    expect(span[0]).toBeLessThan(6)
    expect(span[1]).toBeLessThan(4.5)
    const f = [-1, 0.12, 0.22].map((v) => v / Math.hypot(-1, 0.12, 0.22))
    const right = [f[2]!, 0, -f[0]!].map((v) => v / Math.hypot(f[2]!, f[0]!))
    for (const [lo, hi] of spreadBoxes(plan))
      for (const c of [lo, hi]) {
        const r = (c[0] - target[0]) * right[0]! + (c[2] - target[2]) * right[2]!
        expect(Math.abs(r)).toBeLessThanOrEqual(span[0] + 1e-6)
      }
  })
})
