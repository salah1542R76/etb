import type { GearBuild } from '../core/gearpicker'
import type { BuildParts, Category, Gear, Gpu, Kind } from '../core/model'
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
  /** Radiateur du watercooling, sous le toit, poussé vers la vitre pour passer au-dessus de la mémoire. */
  rad: { x: number; y: number; z: number; unit: number; n: number; length: number; port: number }
  /** Le ventilateur arrière du boîtier, sauf si les tuyaux du radiateur descendent à sa place. */
  rearFan: boolean
  /** Plan de la pompe, posée sur le processeur (axe x). */
  pump: number
  /** Faux quand le processeur affiche l'image lui-même. */
  discrete: boolean
  /** Centre de chaque pièce, dans le repère de la tour : sert à cadrer. */
  at: Record<Kind, V3>
  /** Origine de chaque pièce montée. */
  base: Record<Kind, V3>
  /** Boîte englobante de chaque pièce autour de son origine, à l'échelle 1 : [min, max]. */
  box: Record<Kind, [V3, V3]>
  /** Comment la pièce s'avance quand on la choisit. */
  out: Record<Kind, V3>
  /** Place et échelle de la pièce en vue éclatée, autour de la tour. */
  spread: Record<Kind, { at: V3; scale: number; turn?: V3 }>
  /** Rayon à cadrer. */
  size: Record<Kind, number>
  /** Abscisse de l'origine à partir de laquelle la pièce ne touche plus le boîtier : elle sort par là. */
  clear: Record<Kind, number>
  /** Pièces écartées quand on regarde celle-ci, parce qu'elles la cachent ou la bloquent. */
  aside: Partial<Record<Kind, Kind[]>>
}

/** Légère rotation de présentation quand la pièce est choisie. La carte graphique montre ses ventilateurs. */
export const showTurn = (kind: Kind): V3 => (kind === 'gpu' ? [0, -0.16, -0.35] : [0, -0.16, 0])

/** Carte graphique en unités de scène : longueur, épaisseur, largeur du circuit. */
export const cardOf = (gpu: Pick<Gpu, 'length' | 'watts'>) => ({ L: Math.max(1.9, gpu.length / 100), thick: gpu.watts >= 280 ? 0.6 : 0.5, reach: 1.22 })

/**
 * Nombre minimal de prises 8 broches pour alimenter la carte : la norme PCI Express CEM accorde 75 W
 * par le port et 150 W par prise 8 broches. Certaines cartes récentes ont une seule prise 12V-2x6 à la place.
 */
export const gpuPlugs = (watts: number) => Math.max(0, Math.ceil((watts - 75) / 150))

/** Taille d'une prise 8 broches : en travers, en hauteur, le long de la carte. */
export const PLUG: V3 = [0.13, 0.12, 0.22]

/**
 * Centre de la prise n° i, en repère carte. Elle est soudée sur la tranche côté vitre, dépasse du circuit
 * et de la plaque arrière par le haut : on la voit, et le câble y plonge par le dessus.
 */
export function plugAt(gpu: Pick<Gpu, 'length' | 'watts'>, i: number): V3 {
  const { L, thick, reach } = cardOf(gpu)
  return [-reach / 2, thick / 2 - 0.01, L * 0.06 + i * 0.25]
}

/**
 * Un câble par prise, dans le repère de la tour. Il sort du fond technique sous la carte,
 * la contourne côté vitre, puis plonge dans le dessus de sa prise.
 */
export function gpuCables(plan: TowerPlan, gpu: Pick<Gpu, 'length' | 'watts'>): V3[][] {
  const [gx, gy, gz] = plan.base.gpu
  const [lo] = plan.box.gpu
  const under = gy + lo[1] - 0.15
  const out = gx + lo[0] - 0.2
  const front = plan.board.back + plan.board.w
  return Array.from({ length: gpuPlugs(gpu.watts) }, (_, i) => {
    const [px, py, pz] = plugAt(gpu, i)
    const x = gx + px
    const top = gy + py + PLUG[1] / 2
    const z = gz + pz
    return [
      [plan.tray + 0.04, under, front + 0.24 + i * 0.07],
      [plan.tray - 0.5, under, (front + z) / 2 + 0.2],
      [out, under + 0.05, z],
      [out, top + 0.14, z],
      [x, top + 0.16, z],
      [x, top - 0.03, z],
    ]
  })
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
  const { L: gpuL, thick: gpuThick } = cardOf(parts.gpu)
  const cooler = parts.cooler
  const aio = cooler.type === 'aio'
  const unit = cooler.rad === 280 ? 1.4 : 1.2
  const n = cooler.rad === 360 ? 3 : 2
  const length = Math.min(unit * n + 0.36, D - 0.3)
  // Les tuyaux entrent par le réservoir arrière, au milieu de sa largeur.
  const rad = { x: -W / 2 + 0.1 + unit / 2, y: H - 0.215, z: 0.05, unit, n, length, port: 0.05 - unit * n / 2 - (length - unit * n) / 4 }
  const pump = tray - 0.18
  const reach = Math.min(1.5, cooler.height / 100 - 0.05)

  const base: Record<Kind, V3> = {
    case: [0, 0, 0],
    board: [tray, board.y, board.z],
    // Le substrat repose sur le support, le dissipateur sur la plaque métallique.
    cpu: [tray - 0.12, cpu[1], cpu[2]],
    cooler: aio ? [0, 0, 0] : [tray - 0.17, cpu[1], cpu[2]],
    ram: [tray - 0.3, top - 0.84, back + 2.06],
    // Sous les ailettes du ventirad, au-dessus de la carte graphique.
    ssd: [tray - 0.07, top - 1.55, back + 1.05],
    gpu: [tray - 0.66, top - 2.02, back + gpuL / 2],
    // Devant le fond technique, qui s'arrête au-dessus d'elle.
    psu: [tray - 0.8, shroud / 2 + 0.03, back + 0.78],
  }
  const box: Record<Kind, [V3, V3]> = {
    case: [
      [-W / 2, 0, -D / 2],
      [W / 2, H, D / 2],
    ],
    board: [
      [-0.5, -bh / 2, -bd / 2],
      [0.025, bh / 2, bd / 2],
    ],
    cpu: [
      [-0.05, -0.21, -0.21],
      [0.025, 0.21, 0.21],
    ],
    cooler: aio
      ? [
          [Math.min(rad.x - unit / 2 - 0.02, pump - 0.44), cpu[1] - 0.36, Math.min(rad.z - rad.length / 2, cpu[2] - 0.36)],
          [pump + 0.01, rad.y + 0.135, Math.max(rad.z + rad.length / 2, cpu[2] + 0.36)],
        ]
      : cooler.type === 'fourni'
        ? [
            [-0.51, -0.48, -0.48],
            [0, 0.48, 0.48],
          ]
        : [
            [-1.02 - reach * 0.36, -0.62, cooler.dual ? -0.59 : -0.43],
            [0, 0.62, cooler.dual ? 0.895 : 0.525],
          ],
    ram: [
      [-0.24, -0.665, parts.ram.sticks === 4 ? -0.177 : -0.079],
      [0.225, 0.665, 0.177],
    ],
    ssd: [
      [-0.02, -0.11, -0.41],
      [0.015, 0.11, 0.41],
    ],
    gpu: [
      [-0.68, -gpuThick / 2 - 0.08, -gpuL / 2 - 0.05],
      [0.7, gpuThick / 2 + 0.07, gpuL / 2],
    ],
    psu: [
      [-0.77, -0.415, -0.78],
      [0.77, 0.41, parts.psu.modular ? 0.78 : 1.1],
    ],
  }
  const spread: TowerPlan['spread'] = {
    case: { at: [0, 0, 0], scale: 1 },
    board: { at: base.board, scale: 1 },
    cpu: { at: [-2.2, H - 0.75, -3.1], scale: 2 },
    ssd: { at: [-2.2, H - 2.35, -3.2], scale: 1.5 },
    psu: { at: [-2.2, 0.62, -3.05], scale: 1, turn: [0, 0.22, 0] },
    cooler: aio ? { at: [-1.3, 1.85, 0.2], scale: 1 } : { at: [-1.2, H + 1.15, 0.2], scale: 1.1 },
    ram: { at: [-2.2, H - 0.75, 3.45], scale: 1.25, turn: [0, -0.95, 0] },
    // Debout, ventilateurs vers la caméra : c'est comme ça qu'on la reconnaît.
    gpu: { at: [-2.2, 1.4, D / 2 - 0.2 + gpuL / 2], scale: 1, turn: [0, 0, -1.3] },
  }
  // Une pièce est sortie quand aucune de ses poses (présentation, vue éclatée) ne touche plus le flanc ouvert.
  const clear = {} as Record<Kind, number>
  for (const kind of Object.keys(base) as Kind[]) {
    const s = spread[kind]
    let reachX = box[kind][1][0]
    for (let w = 0; w <= 1; w += 0.125)
      reachX = Math.max(reachX, posedBox(box[kind], 1 + (s.scale - 1) * w, scaled(s.turn ?? STILL, w))[1][0], posedBox(box[kind], 1, scaled(showTurn(kind), w))[1][0])
    clear[kind] = -W / 2 - 0.06 - reachX
  }
  // Le refroidissement couvre le processeur et frôle la mémoire : il sort plus vite qu'eux et rentre après eux.
  for (const under of ['cpu', 'ram'] as const) clear.cooler = Math.min(clear.cooler, base.cooler[0] + clear[under] - base[under][0] - 0.1)

  return {
    W,
    H,
    D,
    tray,
    board,
    cpu,
    shroud,
    aio,
    rad,
    rearFan: parts.case.fans > 0 && (!aio || rad.port - 0.07 > -D / 2 + 0.345),
    pump,
    discrete: parts.gpu.vendor !== 'integre',
    at: { ...base, cooler: aio ? mix(box.cooler[0], box.cooler[1], 0.5) : [base.cooler[0] - 0.75, cpu[1], cpu[2]] },
    base,
    box,
    out: {
      case: [0, 0, 0],
      board: [0, 0, 0],
      cpu: [-2.2, 0.8, -0.6],
      cooler: aio ? [-3.5, 0.5, 0.3] : [-3.0, 0.75, -0.9],
      ram: [-1.9, -0.25, 1.7],
      ssd: [-2.6, -0.2, -0.6],
      gpu: [-3.0, 0, 0.2],
      psu: [-3.6, 0.15, 0.15],
    },
    spread,
    size: { case: 2.9, board: 1.85, cpu: 0.62, cooler: aio ? 1.75 : 1.05, ram: 0.95, ssd: 0.75, gpu: gpuL / 2 + 0.45, psu: 1.1 },
    clear,
    // La mémoire passe sous le ventilateur avant d'une double tour : on écarte le ventirad d'abord.
    aside: { cpu: ['cooler'], board: ['gpu'], ssd: ['gpu'], ...(cooler.dual ? { ram: ['cooler'] as Kind[] } : {}) },
  }
}

const STILL: V3 = [0, 0, 0]
const scaled = ([x, y, z]: V3, k: number): V3 => [x * k, y * k, z * k]
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const mix = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

/** Tourne un point comme three.js le fait pour une rotation d'Euler dans l'ordre XYZ. */
function rotate([x, y, z]: V3, [a, b, c]: V3): V3 {
  const x1 = x * Math.cos(c) - y * Math.sin(c)
  const y1 = x * Math.sin(c) + y * Math.cos(c)
  const x2 = x1 * Math.cos(b) + z * Math.sin(b)
  const z2 = -x1 * Math.sin(b) + z * Math.cos(b)
  return [x2, y1 * Math.cos(a) - z2 * Math.sin(a), y1 * Math.sin(a) + z2 * Math.cos(a)]
}

/** Boîte d'une pièce agrandie puis tournée autour de son origine. */
export function posedBox([lo, hi]: [V3, V3], scale: number, turn: V3 = STILL): [V3, V3] {
  const min: V3 = [Infinity, Infinity, Infinity]
  const max: V3 = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < 8; i++) {
    const p = rotate([(i & 1 ? hi : lo)[0] * scale, (i & 2 ? hi : lo)[1] * scale, (i & 4 ? hi : lo)[2] * scale], turn)
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k]!, p[k]!)
      max[k] = Math.max(max[k]!, p[k]!)
    }
  }
  return [min, max]
}

/** Position de la pièce quand elle est mise en avant, hors de la tour. */
export const PULL = 0.62

export const pulledAt = (plan: TowerPlan, kind: Kind): V3 => mix(plan.base[kind], add(plan.base[kind], plan.out[kind]), PULL)

/**
 * Chemin d'une pièce entre deux places. Depuis l'intérieur, elle glisse d'abord vers le flanc ouvert,
 * change de hauteur et de profondeur là, puis rejoint sa place : elle ne traverse ni le toit, ni le dos,
 * ni la façade. `leave` : l'une des deux places est hors du boîtier, il faut passer par `clear`.
 */
export function routeOf(from: V3, to: V3, clear: number, leave = true): V3[] {
  const level = Math.abs(from[1] - to[1]) < 1e-6 && Math.abs(from[2] - to[2]) < 1e-6
  if (level || (from[0] <= clear && to[0] <= clear)) return [from, to]
  const x = leave ? clear : Math.max(Math.min(from[0], to[0]), clear)
  const path: V3[] = [from]
  for (const p of [[x, from[1], from[2]], [x, to[1], to[2]], to] as V3[]) {
    const last = path.at(-1)!
    if (Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) > 1e-6) path.push(p)
  }
  return path
}

const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t))
  return c * c * (3 - 2 * c)
}

/** Point du chemin au temps t (0 à 1). Chaque tronçon prend la même part du temps : des pièces voisines sortent ensemble. */
export function along(path: V3[], t: number): V3 {
  const legs = path.length - 1
  if (legs < 1) return path[0]!
  const u = smooth(t) * legs
  const i = Math.min(legs - 1, Math.floor(u))
  return mix(path[i]!, path[i + 1]!, u - i)
}

/**
 * Part de la pose d'arrivée (échelle, rotation) au temps t. Une pièce qui sort ne grandit et ne tourne
 * que sur le dernier tronçon, dehors ; une pièce qui rentre reprend sa forme sur le premier.
 */
export function poseOf(path: V3[], t: number, posing: boolean): number {
  const legs = path.length - 1
  if (legs < 1) return 1
  const u = smooth(t) * legs
  return Math.min(1, Math.max(0, posing ? u - (legs - 1) : u))
}

/** Boîtes des pièces en vue éclatée, boîtier compris, dans le repère de la tour. */
export function spreadBoxes(plan: TowerPlan): [V3, V3][] {
  const kinds = (Object.keys(plan.spread) as Kind[]).filter((k) => k !== 'case' && k !== 'board' && (k !== 'gpu' || plan.discrete))
  return [
    [
      [-plan.W / 2, -0.15, -plan.D / 2],
      [plan.W / 2, plan.H, plan.D / 2],
    ],
    ...kinds.map((k): [V3, V3] => {
      const { at, scale, turn } = plan.spread[k]
      const [lo, hi] = posedBox(plan.box[k], scale, turn)
      return [add(lo, at), add(hi, at)]
    }),
  ]
}

/** Direction de la caméra en vue éclatée, dans le repère de la tour. */
const EXPLODED: V3 = [-1, 0.12, 0.22]

/** Cadre de la vue éclatée, calculé sur les pièces étalées : centre, puis demi-largeur et demi-hauteur à l'écran. */
export function explodedFrame(plan: TowerPlan): { target: V3; span: [number, number] } {
  const len = Math.hypot(...EXPLODED)
  const f = scaled(EXPLODED, 1 / len)
  // Droite et haut de l'image pour une caméra qui regarde vers -f, le haut du monde restant en haut.
  const right = scaled([f[2], 0, -f[0]], 1 / Math.hypot(f[2], f[0]))
  const up: V3 = [-right[1] * f[2] + right[2] * f[1], -right[2] * f[0] + right[0] * f[2], -right[0] * f[1] + right[1] * f[0]]
  const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  let [r0, r1, u0, u1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const [lo, hi] of spreadBoxes(plan))
    for (let i = 0; i < 8; i++) {
      const c: V3 = [(i & 1 ? hi : lo)[0], (i & 2 ? hi : lo)[1], (i & 4 ? hi : lo)[2]]
      r0 = Math.min(r0, dot(c, right))
      r1 = Math.max(r1, dot(c, right))
      u0 = Math.min(u0, dot(c, up))
      u1 = Math.max(u1, dot(c, up))
    }
  return { target: add(scaled(right, (r0 + r1) / 2), scaled(up, (u0 + u1) / 2)), span: [(r1 - r0) / 2, (u1 - u0) / 2] }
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
  /** Demi-largeur et demi-hauteur à faire tenir à l'écran, quand un rayon cadrerait mal. */
  span?: [number, number]
}

const turned = (layout: SceneLayout, [x, y, z]: V3): V3 => {
  const { turn } = layout.pc
  return [x * Math.cos(turn) + z * Math.sin(turn), y, -x * Math.sin(turn) + z * Math.cos(turn)]
}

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
      if (!exploded) return { target: fromTower(layout, [0, tower.H / 2, 0]), radius: 3.0, from: turned(layout, [-1, 0.14, 0.34]) }
      const { target, span } = explodedFrame(tower)
      return { target: fromTower(layout, target), radius: Math.max(...span), span, from: turned(layout, EXPLODED) }
    }
    case 'cpu':
    case 'cooler':
    case 'board':
    case 'ram':
    case 'gpu':
    case 'ssd':
    case 'psu': {
      const { at, base, spread } = tower
      const { scale } = spread[focus]
      // Le centre de la pièce suit son origine, à l'échelle de la vue éclatée.
      const place: V3 = exploded ? add(spread[focus].at, scaled(add(at[focus], scaled(base[focus], -1)), scale)) : add(pulledAt(tower, focus), add(at[focus], scaled(base[focus], -1)))
      const target = fromTower(layout, place)
      const tilt: V3 = focus === 'gpu' ? [-1, 0.14, 0.5] : focus === 'psu' ? [-1, 0.4, 0.2] : [-1, 0.24, 0.5]
      return { target, radius: tower.size[focus] * 1.28 * (exploded ? scale : 1), from: turned(layout, tilt) }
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
