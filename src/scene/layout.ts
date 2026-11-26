import type { GearBuild } from '../core/gearpicker'
import type { BuildParts, Category, Gear, Kind } from '../core/model'
import type { Focus } from '../state/workspace'

/** Une unité de scène vaut dix centimètres. Le dessus du bureau est à y = 0. */
export type V3 = [number, number, number]

export const FLOOR = -7.3
export const WALL = -5.2

export interface TowerPlan {
  W: number
  H: number
  D: number
  /** Plan de la carte mère (axe x). */
  tray: number
  board: { w: number; h: number; y: number; z: number; top: number; back: number }
  cpu: V3
  shroud: number
  aio: boolean
  /** Centre de chaque pièce, dans le repère de la tour. */
  at: Record<Kind, V3>
  /** Comment la pièce s'avance quand on la choisit. */
  out: Record<Kind, V3>
  /** Place et échelle de la pièce en vue éclatée, autour de la tour. */
  spread: Record<Kind, { at: V3; scale: number; turn?: V3 }>
  /** Rayon à cadrer. */
  size: Record<Kind, number>
}

export function towerPlan(parts: BuildParts): TowerPlan {
  const compact = parts.case.fits.length === 1
  const W = compact ? 2.15 : 2.3
  const H = compact ? 4.05 : 4.7
  const D = compact ? 4.1 : 4.55
  const tray = W / 2 - 0.42
  const atx = parts.board.size === 'ATX'
  const bh = atx ? 3.05 : 2.44
  const bd = 2.44
  const top = H - 0.42
  const back = -D / 2 + 0.16
  const board = { w: bd, h: bh, y: top - bh / 2, z: back + bd / 2, top, back }
  const cpu: V3 = [tray, top - 0.82, back + 1.12]
  const shroud = compact ? 0.92 : 1.0
  const gpuL = Math.max(1.9, parts.gpu.length / 100)
  const aio = parts.cooler.type === 'aio'
  return {
    W,
    H,
    D,
    tray,
    board,
    cpu,
    shroud,
    aio,
    at: {
      case: [0, H / 2, 0],
      board: [tray, board.y, board.z],
      cpu: [tray - 0.06, cpu[1], cpu[2]],
      cooler: aio ? [0, H - 0.5, 0.1] : [tray - 0.75, cpu[1], cpu[2]],
      ram: [tray - 0.3, top - 0.84, back + 2.06],
      ssd: [tray - 0.07, top - 1.5, back + 1.05],
      gpu: [tray - 0.66, top - 2.02, back + gpuL / 2],
      psu: [0.1, shroud / 2 + 0.03, back + 0.78],
    },
    out: {
      case: [0, 0, 0],
      board: [0.2, 0.2, 0],
      cpu: [-1.5, 0.9, -1.2],
      cooler: aio ? [-3.2, 0.5, 0.3] : [-3.0, 0.75, -0.9],
      ram: [-1.9, 1.0, 1.7],
      ssd: [-2.6, 0.1, -2.0],
      gpu: [-2.7, -0.55, 0.5],
      psu: [-1.4, -0.1, -2.5],
    },
    spread: {
      case: { at: [0, 0, 0], scale: 1 },
      board: { at: [tray, board.y, board.z], scale: 1 },
      cpu: { at: [-2.2, H - 0.75, -3.75], scale: 2 },
      ssd: { at: [-2.2, H - 2.35, -3.85], scale: 1.5 },
      psu: { at: [-2.2, 0.62, -3.7], scale: 1, turn: [0, 0.22, 0] },
      cooler: aio ? { at: [-1.3, 2.35, 0.2], scale: 1 } : { at: [-1.2, H + 1.15, 0.2], scale: 1.1 },
      ram: { at: [-2.2, H - 0.75, 3.45], scale: 1.25, turn: [0, -0.95, 0] },
      gpu: { at: [-2.2, 1.3, 3.05 + gpuL / 2 - 0.6], scale: 1, turn: [0, 0, -0.62] },
    },
    size: { case: 2.9, board: 1.85, cpu: 0.62, cooler: aio ? 1.75 : 1.05, ram: 0.95, ssd: 0.75, gpu: gpuL / 2 + 0.45, psu: 1.1 },
  }
}

export interface ScreenPlan {
  w: number
  h: number
  x: number
  y: number
  z: number
  curved: boolean
}

export interface SceneLayout {
  deskW: number
  deskD: number
  pc: { pos: V3; turn: number; onDesk: boolean }
  tower: TowerPlan
  screen: ScreenPlan | undefined
  keyboard: V3
  mouse: V3
  has: (category: Category) => Gear | undefined
}

/** Forme de l'écran : largeur divisée par hauteur. */
export const screenRatio = (shape: { ultrawide?: boolean; inches?: number }) => (shape.ultrawide ? ((shape.inches ?? 0) > 40 ? 32 / 9 : 43 / 18) : 16 / 9)

export function planScene(parts: BuildParts, gear: GearBuild): SceneLayout {
  const found = new Map(gear.lines.map((l) => [l.category, l.item]))
  const has = (category: Category) => found.get(category)
  const deskW = (has('bureau')?.shape.width ?? 1.4) * 10
  const deskD = deskW >= 16 ? 7.6 : 7
  const tower = towerPlan(parts)

  const inches = has('ecran')?.shape.inches
  let screen: ScreenPlan | undefined
  let onDesk = true
  if (inches) {
    const ratio = screenRatio(has('ecran')!.shape)
    const diag = inches * 0.254
    const h = diag / Math.sqrt(1 + ratio * ratio)
    const w = h * ratio
    onDesk = w <= deskW - 5.3
    const x = onDesk ? -deskW / 2 + (deskW - 4.1) / 2 + 0.1 : 0
    screen = { w, h, x, y: 1.15 + h / 2, z: -1.75, curved: !!has('ecran')!.shape.curved }
  }
  const pc = onDesk
    ? { pos: [deskW / 2 - 1.95, 0, -0.75] as V3, turn: 0.5, onDesk }
    : { pos: [deskW / 2 + 2.35, -0.4, -0.6] as V3, turn: 0.5, onDesk }
  const centre = screen?.x ?? -1.6
  return {
    deskW,
    deskD,
    pc,
    tower,
    screen,
    keyboard: [centre - 0.75, 0, 1.55],
    mouse: [centre + 2.35, 0, 1.6],
    has,
  }
}

/** Passe un point du repère de la tour au repère de la scène. */
export function fromTower(layout: SceneLayout, [x, y, z]: V3): V3 {
  const { pos, turn } = layout.pc
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  return [pos[0] + x * c + z * s, pos[1] + 0.14 + y, pos[2] - x * s + z * c]
}

export interface Shot {
  target: V3
  /** Direction de la caméra depuis la cible. */
  from: V3
  radius: number
}

const turned = (layout: SceneLayout, [x, y, z]: V3): V3 => {
  const { turn } = layout.pc
  return [x * Math.cos(turn) + z * Math.sin(turn), y, -x * Math.sin(turn) + z * Math.cos(turn)]
}

/** Position de la pièce quand elle est mise en avant, hors de la tour. */
export const PULL = 0.62

export function shotFor(focus: Focus, layout: SceneLayout, exploded: boolean): Shot {
  const { tower, screen, deskW } = layout
  const chair = !!layout.has('chaise')
  const gearShot = (target: V3, radius: number, from: V3 = [-0.25, 0.5, 1]): Shot => ({ target, radius, from })
  const overview: Shot = layout.pc.onDesk
    ? { target: [chair ? -1.5 : -0.2, -0.2, 0], radius: deskW / 2 + (chair ? 2.1 : 0.5), from: [-0.2, 0.3, 1] }
    : { target: [chair ? 0 : 1.2, -0.2, 0], radius: deskW / 2 + (chair ? 3.4 : 2.2), from: [-0.2, 0.3, 1] }

  switch (focus) {
    case null:
      return overview
    case 'pc':
    case 'case': {
      const target = fromTower(layout, exploded ? [-0.9, tower.H / 2 + 0.75, 0.35] : [0, tower.H / 2, 0])
      return { target, radius: exploded ? 4.75 : 3.0, from: turned(layout, exploded ? [-1, 0.12, 0.22] : [-1, 0.14, 0.34]) }
    }
    case 'cpu':
    case 'cooler':
    case 'board':
    case 'ram':
    case 'gpu':
    case 'ssd':
    case 'psu': {
      const at = tower.at[focus]
      const out = tower.out[focus]
      const spread = tower.spread[focus].at
      const place: V3 = exploded
        ? focus === 'cooler' && tower.aio
          ? [spread[0] + at[0], spread[1] + at[1] - 0.6, at[2]]
          : spread
        : [at[0] + out[0] * PULL, at[1] + out[1] * PULL, at[2] + out[2] * PULL]
      const target = fromTower(layout, place)
      const tilt: V3 = focus === 'gpu' ? [-1, 0.34, 0.5] : focus === 'psu' ? [-1, 0.4, 0.2] : [-1, 0.24, 0.5]
      return { target, radius: tower.size[focus] * 1.28 * (exploded ? tower.spread[focus].scale : 1), from: turned(layout, tilt) }
    }
    case 'ecran':
      return screen ? gearShot([screen.x, screen.y - 0.15, screen.z], Math.max(screen.w / 2, screen.h) * 0.98, [-0.22, 0.16, 1]) : overview
    case 'bras':
      return screen ? gearShot([screen.x, screen.y - 0.3, screen.z - 0.7], screen.w * 0.42, [-1, 0.3, 0.25]) : overview
    case 'webcam':
      return screen ? gearShot([screen.x, screen.y + screen.h / 2 + 0.2, screen.z], 0.75, [-0.35, 0.25, 1]) : overview
    case 'lampe':
      return screen ? gearShot([screen.x, screen.y + 0.2, screen.z], screen.w * 0.5, [-0.3, 0.34, 1]) : overview
    case 'clavier':
      return gearShot([layout.keyboard[0], 0.15, layout.keyboard[2]], 2.5, [-0.22, 0.85, 0.9])
    case 'souris':
      return gearShot([layout.mouse[0], 0.25, layout.mouse[2]], 0.95, [-0.75, 0.6, 0.85])
    case 'tapis':
      return gearShot([layout.keyboard[0] + 1.2, 0, layout.keyboard[2]], 4.6, [-0.1, 1, 0.75])
    case 'casque':
      return gearShot([-deskW / 2 + 1.15, -1.4, layout.deskD / 2 - 0.1], 1.7, [0.12, 0.1, 1])
    case 'micro':
      return layout.has('micro')?.shape.arm ? gearShot([layout.keyboard[0] - 2.1, 2.5, 0.7], 1.9, [0.3, 0.16, 1]) : gearShot([layout.keyboard[0] - 2.6, 1.0, 0.1], 1.5, [0.2, 0.3, 1])
    case 'enceintes':
      return screen ? gearShot([screen.x, 0.9, screen.z + 0.6], screen.w / 2 + 1.5, [-0.15, 0.3, 1]) : gearShot([-1, 0.9, -1], 4)
    case 'bureau':
      return gearShot([0, -2.6, 0], deskW / 2 + 0.6, [-0.55, 0.3, 1])
    case 'chaise':
      return gearShot([-deskW / 2 - 2.9, -1.6, 0.6], 5.6, [0.2, 0.2, 1])
  }
}
