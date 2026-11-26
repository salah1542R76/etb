import { CatmullRomCurve3, Vector3 } from 'three'
import { FLOOR, WALL } from './layout'

/** Les murs de la pièce. Le bureau est contre le mur du fond (z0), la fenêtre à gauche (x0). */
export const ROOM = { x0: -23, x1: 23, z0: WALL, z1: 32, y0: FLOOR, y1: 18.7 } as const

/** Ouverture de la fenêtre, dans le mur de gauche. */
export const WINDOW = { z0: 3.6, z1: 16.6, y0: -1.6, y1: 13.6 } as const

/** Porte, dans le mur de devant. */
export const DOOR = { x0: -1, x1: 7.6, y1: 13.2 } as const

/** Place au sol de chaque meuble : le robot passe entre. */
export const FOOTPRINTS = [
  { name: 'bureau et chaise', x0: -15.6, x1: 13.8, z0: -5.2, z1: 4.2 },
  { name: 'plante', x0: -21.8, x1: -17.4, z0: -4.2, z1: 0.4 },
  { name: 'banquette', x0: -23, x1: -17.6, z0: 3, z1: 17.2 },
  { name: 'buffet', x0: -20.5, x1: -6, z0: 28.4, z1: 32 },
  { name: 'bibliothèque', x0: 19.5, x1: 23, z0: -4.4, z1: 10 },
  { name: 'lampadaire', x0: 18.6, x1: 21, z0: 10.6, z1: 12.8 },
  { name: 'canapé', x0: 13.6, x1: 22.8, z0: 13.4, z1: 30.4 },
  { name: 'table basse', x0: 1.2, x1: 7.8, z0: 17.2, z1: 23.8 },
  { name: 'guitare', x0: -22.6, x1: -18.4, z0: 20.6, z1: 25 },
  { name: 'plante de la porte', x0: 10.4, x1: 13, z0: 29.2, z1: 31.8 },
  { name: 'pouf', x0: -7.6, x1: -3.4, z0: 19.4, z1: 23.6 },
] as const

/** De quel côté regarde-t-on ? Un mur vu de dos, ou collé à l'œil, s'efface. */
export function facesRoom({ x, y, z }: { x: number; y: number; z: number }) {
  return {
    back: z > ROOM.z0 + 0.4,
    front: z < ROOM.z1 - 3.4,
    left: x > ROOM.x0 + 1.2,
    right: x < ROOM.x1 - 3.4,
    top: y < ROOM.y1 - 0.6,
  }
}

const TURN = Math.PI * 2

/** Angles des aiguilles, négatifs : on tourne vers la droite. */
export function clockHands(now: Date) {
  const s = now.getSeconds() + now.getMilliseconds() / 1000
  const m = now.getMinutes() + s / 60
  const h = (now.getHours() % 12) + m / 60
  return { hour: -(h / 12) * TURN, minute: -(m / 60) * TURN, second: -(s / 60) * TURN }
}

export const ROBOT = { radius: 1.6, period: 104 } as const

const path = new CatmullRomCurve3(
  (
    [
      [16.8, 2.6], [16, 9], [10.8, 13], [10.7, 20], [10, 26], [4.5, 27.8], [-2, 26.2], [-9.5, 25.9], [-14.4, 22.5], [-14.6, 15], [-13, 9], [-6, 8], [2, 7.6], [9, 7.6], [13.9, 7.2],
    ] as const
  ).map(([x, z]) => new Vector3(x, 0, z)),
  true,
  'centripetal',
)
const at = new Vector3()
const way = new Vector3()

/** Où se trouve le robot aspirateur à l'instant t, et vers où il regarde. */
export function robotAt(t: number) {
  const u = (((t / ROBOT.period) % 1) + 1) % 1
  path.getPointAt(u, at)
  path.getTangentAt(u, way)
  return { x: at.x, z: at.z, heading: Math.atan2(way.x, way.z) }
}
