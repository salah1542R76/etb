import type { AssemblyStepId } from '../../core/assembly'
import type { BuildParts } from '../../core/model'
import { cardOf, type TowerPlan, type V3 } from '../layout'

/** Une pose clé d'une pièce : décalage depuis sa place et rotation, au moment `at` (0 à 1) de l'étape. */
export interface Key {
  at: number
  off?: V3
  turn?: V3
}

const ZERO: V3 = [0, 0, 0]
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (t: number) => t * t * (3 - 2 * t)
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

/** Part d'avancement entre `a` et `b` (0 avant, 1 après). */
export const span = (k: number, a: number, b: number) => clamp01((k - a) / (b - a))

/** Pose au temps `k` : on glisse en douceur d'une clé à la suivante, et on reste sur la dernière. */
export function sample(keys: readonly Key[], k: number): { off: V3; turn: V3 } {
  const first = keys[0]
  if (!first) return { off: ZERO, turn: ZERO }
  if (k <= first.at) return { off: first.off ?? ZERO, turn: first.turn ?? ZERO }
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1]!
    const b = keys[i]!
    if (k <= b.at) {
      const w = smooth(span(k, a.at, b.at))
      return { off: mix(a.off ?? ZERO, b.off ?? ZERO, w), turn: mix(a.turn ?? ZERO, b.turn ?? ZERO, w) }
    }
  }
  const last = keys.at(-1)!
  return { off: last.off ?? ZERO, turn: last.turn ?? ZERO }
}

/** Durée d'une étape, en secondes. */
export const DURATION = 6.5

/** Couchée face en haut : la carte tourne d'un quart de tour autour de l'axe z (sa face, côté -x, regarde vers le ciel). */
export const BENCH_TURN: V3 = [0, 0, -Math.PI / 2]

/** Centre de la carte mère montée, dans le repère de la tour. */
export const boardCenter = (plan: TowerPlan): V3 => [plan.tray, plan.board.y, plan.board.z]

/** Dessus de la boîte en carton sur laquelle la carte attend, à côté du flanc ouvert. Le bureau est à y = -0,14. */
export const BENCH_TOP = 0.36

/** Où la carte mère couchée a son centre, posée sur sa boîte à côté du boîtier. */
export const benchCenter = (plan: TowerPlan): V3 => [-plan.W / 2 - 0.55 - plan.board.h / 2, BENCH_TOP + 0.025, 0]

/** Un point du repère de la carte montée, vu quand la carte est couchée sur sa boîte. */
export function benchPoint(plan: TowerPlan, [x, y, z]: V3): V3 {
  const [cx, cy, cz] = boardCenter(plan)
  const [bx, by, bz] = benchCenter(plan)
  // Quart de tour : (x, y) devient (y, -x).
  return [bx + (y - cy), by - (x - cx), bz + (z - cz)]
}

/**
 * Trous de fixation de la carte mère (y, z dans le repère de la tour). Neuf en ATX (trois rangées de trois),
 * six pour une microATX (le minimum courant : certaines en ont huit).
 */
export function holes(plan: TowerPlan, size: BuildParts['board']['size']): [number, number][] {
  const { top, h, back, w, y } = plan.board
  const rows = [top - 0.12, y, top - h + 0.12]
  const cols = size === 'ATX' ? [back + 0.12, back + w * 0.5, back + w - 0.12] : [back + 0.12, back + w - 0.12]
  return rows.flatMap((r) => cols.map((c): [number, number] => [r, c]))
}

/** Hauteurs des caches de slot du dos du boîtier, comme le châssis les dessine. */
export const slotY = (plan: TowerPlan, i: number) => plan.shroud + 0.2 + i * 0.26

/** Caches à retirer pour la carte graphique : le slot de la prise et ceux que son radiateur couvre en dessous. */
export function coversFor(plan: TowerPlan, gpu: BuildParts['gpu']): number[] {
  const count = cardOf(gpu).thick >= 0.6 ? 3 : 2
  const y = plan.base.gpu[1] + 0.18
  let best = 0
  for (let i = 0; i < 20; i++) if (Math.abs(slotY(plan, i) - y) < Math.abs(slotY(plan, best) - y)) best = i
  return Array.from({ length: count }, (_, j) => best - j).filter((i) => i >= 0)
}

export interface AssemblyShot {
  /** Point regardé, repère de la tour. */
  target: V3
  /** Direction de la caméra depuis le point, repère de la tour. */
  from: V3
  radius: number
}

/** Cadre de chaque étape : ce qu'on regarde et d'où. */
export function shotOf(id: AssemblyStepId, plan: TowerPlan, parts: BuildParts): AssemblyShot {
  const { base, H, W, tray, board } = plan
  const onBench = (p: V3, radius: number): AssemblyShot => ({ target: benchPoint(plan, p), from: [-0.55, 1, 0.45], radius })
  switch (id) {
    case 'boitier':
      return { target: [tray, H / 2, 0], from: [-1, 0.3, 0.35], radius: 2.9 }
    case 'cpu':
      return onBench(base.cpu, 0.85)
    case 'ram':
      return onBench(base.ram, 1.05)
    case 'ssd':
      return onBench(base.ssd, 0.85)
    case 'refroidissement':
      return parts.cooler.type === 'aio' ? { target: [tray - 0.7, H - 1.2, 0], from: [-1, 0.35, 0.4], radius: 2.5 } : onBench(base.cpu, 1.5)
    case 'carte':
      return { target: [-W / 2 - 0.9, H / 2 - 0.3, 0], from: [-0.75, 0.45, 0.6], radius: 3.9 }
    case 'alim':
      return { target: [base.psu[0], base.psu[1] + 0.3, base.psu[2] - 0.4], from: [-1, 0.45, -0.75], radius: 1.9 }
    case 'gpu':
      return { target: [base.gpu[0], base.gpu[1], base.gpu[2] - 0.3], from: [-1, 0.3, -0.25], radius: cardOf(parts.gpu).L / 2 + 0.9 }
    case 'cables':
      return { target: [tray - 0.3, board.top - 1.1, board.back + 1.5], from: [-1, 0.25, 0.4], radius: 2.1 }
    case 'facade':
      return { target: [tray - 0.2, board.top - board.h + 0.4, board.back + 1.3], from: [-1, 0.15, 0.45], radius: 1.7 }
    case 'rangement':
      return { target: [tray + 0.2, H / 2, 0], from: [1, 0.3, 0.35], radius: 2.8 }
    case 'verifs':
      return { target: [0, H / 2, 0], from: [-1, 0.25, 0.5], radius: 3.1 }
  }
}
