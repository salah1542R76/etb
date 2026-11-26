import * as THREE from 'three'
import { leafMaterial } from './breeze'
import type { V3 } from './layout'
import { aluminium, diffuserMaterial, printed, solid } from './materials'
import { Kit, type Skin } from './merge'
import { themed } from './palette'
import { DOOR, ROOM, WINDOW } from './roomplan'
import { cylinder, frame, lathe, plane, roundedBox, sphere, torus, tube } from './shapes'
import { fadeTexture, posterTexture, softDot } from './textures'

const { x0, x1, y0, y1, z0, z1 } = ROOM
const HALF = Math.PI / 2
const CUBE = new THREE.BoxGeometry(1, 1, 1)

/** Abat-jour et lanterne : allumés la nuit. */
export const lampshade = new THREE.MeshStandardMaterial({ color: '#f6ecd8', emissive: '#ffcf8f', emissiveIntensity: 0, roughness: 0.9, side: THREE.DoubleSide })
/** Halo des rubans lumineux sur le mur. */
export const halo = new THREE.MeshBasicMaterial({ map: fadeTexture(), color: '#fff1d6', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
/** Ombre douce sous un meuble : une image, pas un calcul. */
const footing = new THREE.MeshBasicMaterial({ map: softDot('24,18,12'), transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 })
const mirror = new THREE.MeshStandardMaterial({ color: '#dfe6e8', metalness: 1, roughness: 0.07 })
const brass = solid('brass', { color: '#c9a45c', roughness: 0.32, metalness: 0.85 })
const ink = '!#1c1f23'

const BOOKS = ['#b5533c', '#d9a441', '#2f5d50', '#e8e0cf', '#27364f', '#7d8f69', '#c98b6b', '#8c3b3b', '#d8cfc0', '#40566b', '#f0c987', '#5d4a66']
const GREENS = ['#3f7d55', '#4c8a62', '#2f6b4a', '#5f9a68', '#39724f']

/** Hasard reproductible : la pièce est la même à chaque visite. */
function dice(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}
const pick = <T>(list: T[], r: () => number) => list[Math.floor(r() * list.length)]!

/** Boîte franche : 12 triangles, pour tout ce qui est petit ou loin. */
const box = (k: Kit, skin: Skin, size: V3, at: V3, turn: V3 = [0, 0, 0], cast = false) => k.add(CUBE, skin, at, turn, size, cast)
/** Boîte aux bords doux, pour ce qu'on voit de près. */
const soft = (k: Kit, skin: Skin, [w, h, d]: V3, at: V3, r = 0.08, turn: V3 = [0, 0, 0], cast = false) => k.add(roundedBox(w, h, d, r, 3), skin, at, turn, 1, cast)

const leafShape = (() => {
  const cache = new Map<string, THREE.BufferGeometry>()
  return (len: number, width: number, bend: number) => {
    const key = `${len}:${width}:${bend}`
    let g = cache.get(key)
    if (!g) {
      g = new THREE.PlaneGeometry(1, 1, 4, 7)
      const pos = g.getAttribute('position') as THREE.BufferAttribute
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i)
        const v = pos.getY(i) + 0.5
        const half = Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.06) ** 0.85) * width
        pos.setXYZ(i, u * half, v * len * (1 - bend * 0.12 * v), v * v * len * bend * 0.5 - Math.abs(u) * half * 0.35)
      }
      g.computeVertexNormals()
      cache.set(key, g)
    }
    return g
  }
})()

/** Une plante en pot : des feuilles en spirale, plus couchées vers le bas. */
function bush(k: Kit, at: V3, o: { leaves: number; len: number; width: number; stem: number; seed: number; spread?: number }) {
  const r = dice(o.seed)
  for (let i = 0; i < o.leaves; i++) {
    const t = i / o.leaves
    const a = i * 2.399 + r() * 0.5
    const lean = (0.22 + t * 0.95) * (o.spread ?? 1)
    const reach = o.stem * (0.55 + (1 - t) * 0.5)
    k.within(at, [0, HALF - a, 0], (kit) =>
      kit.within([0, 0, 0], [lean, 0, 0], (arm) => {
        if (o.stem > 0.5) arm.add(cylinder(0.03 + o.len * 0.008, 0.05 + o.len * 0.012, reach, 6, true), [leafMaterial, '#4d6b45'], [0, reach / 2, 0], [0, 0, 0], 1, false)
        arm.add(leafShape(o.len, o.width, 1), [leafMaterial, pick(GREENS, r)], [0, reach, 0], [0.18 + r() * 0.3, (r() - 0.5) * 0.5, 0], 0.8 + r() * 0.35, true)
      }),
    )
  }
}

const POT: [number, number][] = [[0, 0], [0.62, 0], [0.7, 0.06], [0.86, 1.16], [0.9, 1.2], [0.9, 1.3], [0.82, 1.3], [0.78, 1.14], [0, 1.1]]

function potted(k: Kit, at: V3, size: number, tone: string, o: Parameters<typeof bush>[2]) {
  k.add(lathe(POT, 28), tone, at, [0, 0, 0], size)
  k.add(cylinder(0.79, 0.79, 0.02, 20), '#4b3a30', [at[0], at[1] + 1.15 * size, at[2]], [0, 0, 0], size, false)
  bush(k, [at[0], at[1] + 1.12 * size, at[2]], o)
}

/** Une rangée de livres. `along` : l'axe de l'étagère. */
function books(k: Kit, r: () => number, from: number, to: number, at: V3, depth: number, tall: number, along: 'x' | 'z') {
  let p = from
  while (p < to - 0.25) {
    const w = 0.22 + r() * 0.3
    const h = tall * (0.68 + r() * 0.32)
    const d = depth * (0.8 + r() * 0.2)
    const lean = r() > 0.93 ? 0.14 : 0
    if (along === 'x') box(k, pick(BOOKS, r), [w, h, d], [p + w / 2, at[1] + h / 2, at[2]], [0, 0, -lean])
    else box(k, pick(BOOKS, r), [d, h, w], [at[0], at[1] + h / 2, p + w / 2], [lean, 0, 0])
    p += w + 0.02 + lean * 1.4
  }
}

function pile(k: Kit, r: () => number, at: V3, count: number) {
  let y = at[1]
  for (let i = 0; i < count; i++) {
    const h = 0.18 + r() * 0.16
    box(k, pick(BOOKS, r), [1.5 - i * 0.08, h, 1.1], [at[0], y + h / 2, at[2]], [0, (r() - 0.5) * 0.5, 0])
    y += h + 0.005
  }
  return y
}

function picture(k: Kit, which: number, w: number, h: number, at: V3, turn: V3 = [0, 0, 0], wood: Skin = ink) {
  k.within(at, turn, (f) => {
    f.add(frame(w + 0.5, h + 0.5, 0.22, 0.24, 0.02), wood, [0, 0, 0.12])
    f.add(plane(w + 0.3, h + 0.3), '#f4f0e6', [0, 0, 0.06], [0, 0, 0], 1, false)
    f.add(plane(w * 0.84, h * 0.84), printed(posterTexture(which), `poster:${which}`, 0.75), [0, 0, 0.08], [0, 0, 0], 1, false)
  })
}

const shadowOf = (k: Kit, x: number, z: number, w: number, d: number, y = 0.02) => k.add(plane(1, 1), footing, [x, y0 + y, z], [-HALF, 0, 0], [w, d, 1], false)

/** Mur du fond : lames de bois, étagères, affiches, panneaux lumineux. */
export function backDecor() {
  const k = new Kit()
  const r = dice(41)
  box(k, themed.trim, [x1 - x0, 1, 0.16], [0, y0 + 0.5, z0 + 0.08])

  const tall = y1 - y0 - 1.5
  const mid = y0 + 1.1 + tall / 2
  box(k, '#191715', [9.2, tall, 0.06], [14.6, mid, z0 + 0.05])
  for (let i = 0; i < 21; i++) box(k, themed.wood, [0.25, tall, 0.32], [10.4 + i * 0.42, mid, z0 + 0.22])
  for (const side of [-1, 1]) {
    box(k, diffuserMaterial, [0.1, tall, 0.1], [14.6 + side * 4.72, mid, z0 + 0.1])
    k.add(plane(tall, 2.6), halo, [14.6 + side * 6.1, mid, z0 + 0.04], [0, 0, side * HALF], 1, false)
  }

  // Longue étagère au-dessus de l'écran.
  soft(k, themed.wood, [12.4, 0.34, 2.3], [-1.3, 7.35, z0 + 1.15], 0.05, [0, 0, 0], true)
  box(k, diffuserMaterial, [11.6, 0.06, 0.1], [-1.3, 7.16, z0 + 0.4])
  k.add(plane(12, 3.4), halo, [-1.3, 5.45, z0 + 0.05], [0, 0, 0], 1, false)
  const top = 7.52
  books(k, r, -7.2, -4.3, [0, top, z0 + 1.1], 1.5, 2.2, 'x')
  const stack = pile(k, r, [-3.1, top, z0 + 1.1], 3)
  potted(k, [-3.1, stack, z0 + 1.1], 0.42, '#e6d8c2', { leaves: 12, len: 0.9, width: 0.34, stem: 0.2, seed: 4 })
  picture(k, 4, 1.5, 2, [-1.2, top + 1.2, z0 + 0.7], [-0.16, 0, 0], '!#d9cfbd')
  // Petit robot de collection.
  soft(k, '!#e8e4da', [0.8, 0.9, 0.6], [0.8, top + 0.75, z0 + 1.2], 0.14)
  soft(k, '!#e8e4da', [1, 0.72, 0.7], [0.8, top + 1.62, z0 + 1.2], 0.22)
  box(k, ink, [0.72, 0.3, 0.02], [0.8, top + 1.62, z0 + 1.56])
  for (const s of [-1, 1]) {
    k.add(sphere(0.07, 12), '!#8ff0c2', [0.8 + s * 0.17, top + 1.63, z0 + 1.57], [0, 0, 0], 1, false)
    soft(k, '!#c9c3b5', [0.22, 0.34, 0.4], [0.8 + s * 0.22, top + 0.17, z0 + 1.2], 0.06)
    soft(k, '!#c9c3b5', [0.2, 0.62, 0.24], [0.8 + s * 0.54, top + 0.78, z0 + 1.2], 0.08)
  }
  k.add(cylinder(0.02, 0.02, 0.4, 8), ink, [0.8, top + 2.15, z0 + 1.2])
  k.add(sphere(0.08, 12), '!#e0744f', [0.8, top + 2.38, z0 + 1.2])
  // Appareil photo.
  soft(k, '!#2a2d30', [1.3, 0.8, 0.5], [2.5, top + 0.42, z0 + 1.1], 0.1)
  soft(k, '!#c8c9c9', [1.3, 0.22, 0.48], [2.5, top + 0.86, z0 + 1.1], 0.06)
  k.add(cylinder(0.3, 0.33, 0.4, 28), '!#1a1c1e', [2.5, top + 0.4, z0 + 1.5], [HALF, 0, 0])
  // Plante qui retombe.
  potted(k, [4.1, top, z0 + 1.1], 0.5, '#c98b6b', { leaves: 16, len: 0.95, width: 0.4, stem: 0.3, seed: 12, spread: 1.5 })
  for (const [i, x] of [3.7, 4.4, 4.8].entries())
    for (let j = 0; j < 7; j++) k.add(leafShape(0.6, 0.3, 1), [leafMaterial, GREENS[(i + j) % 5]!], [x + Math.sin(j * 1.7 + i) * 0.18, top - 0.1 - j * 0.42, z0 + 2.35 + Math.sin(j) * 0.08], [2.4, (i + j) * 2.1, 0], 0.9, false)

  // Petite étagère haute, vinyles et globe.
  soft(k, themed.wood, [7, 0.3, 2], [6, 11.2, z0 + 1], 0.05, [0, 0, 0], true)
  for (let i = 0; i < 9; i++) box(k, pick(BOOKS, r), [0.07, 2.5, 2], [3.1 + i * 0.16, 12.6, z0 + 1], [0, 0, -0.06 - i * 0.004])
  k.add(sphere(0.95, 32), '!#7fb0c4', [6.2, 12.75, z0 + 1.1])
  k.add(torus(1.06, 0.04, 40, Math.PI * 1.1), brass, [6.2, 12.75, z0 + 1.1], [0, 0, -0.7])
  k.add(cylinder(0.5, 0.56, 0.16, 28), themed.wood, [6.2, 11.45, z0 + 1.1])
  books(k, r, 7.6, 9.3, [0, 11.36, z0 + 1], 1.4, 2, 'x')

  picture(k, 0, 4.2, 5.6, [-5.6, 13.1, z0])
  picture(k, 1, 3.1, 4.1, [-0.6, 13.6, z0], [0, 0, 0], themed.wood)

  // Panneaux lumineux en nid d'abeille.
  const s = 1.3
  for (const [q, p] of [[0, 0], [1, 0], [0, 1], [-1, 1], [-1, 0], [1, -1], [2, -1], [-2, 1]] as const)
    k.add(cylinder(s, s, 0.2, 6), diffuserMaterial, [-15.4 + (q + p / 2) * s * 1.8, 9.2 + p * s * 1.56, z0 + 0.14], [HALF, 0, 0], 1, false)
  return k.build()
}

/** Mur de gauche : encadrement de fenêtre, tringle, rebord fleuri. */
export function leftDecor() {
  const k = new Kit()
  const zc = (WINDOW.z0 + WINDOW.z1) / 2
  const yc = (WINDOW.y0 + WINDOW.y1) / 2
  const w = WINDOW.z1 - WINDOW.z0
  const h = WINDOW.y1 - WINDOW.y0
  box(k, themed.trim, [0.16, 1, z1 - z0], [x0 + 0.08, y0 + 0.5, (z0 + z1) / 2])
  // Encadrement, tableau, rebord.
  for (const s of [-1, 1]) {
    box(k, themed.trim, [0.3, h + 1.5, 0.75], [x0 + 0.1, yc, zc + s * (w / 2 + 0.37)])
    box(k, themed.trim, [1.3, h, 0.06], [x0 - 0.65, yc, zc + s * w * 0.5])
  }
  box(k, themed.trim, [0.3, 0.75, w + 1.5], [x0 + 0.1, WINDOW.y1 + 0.37, zc])
  box(k, themed.trim, [1.3, 0.06, w], [x0 - 0.65, WINDOW.y1, zc])
  soft(k, themed.trim, [2.6, 0.32, w + 1.8], [x0 + 0.1, WINDOW.y0 - 0.12, zc], 0.06, [0, 0, 0], true)
  // Châssis et croisillons.
  const sash = x0 - 0.85
  for (const s of [-1, 1]) {
    box(k, themed.trim, [0.4, h, 0.6], [sash, yc, zc + s * (w / 2 - 0.3)])
    box(k, themed.trim, [0.4, 0.6, w], [sash, yc + s * (h / 2 - 0.3), zc])
  }
  box(k, themed.trim, [0.4, h, 0.5], [sash, yc, zc])
  box(k, themed.trim, [0.26, 0.34, w], [sash, yc + 2.2, zc])
  box(k, brass, [0.5, 0.9, 0.16], [sash + 0.3, yc - 1.4, zc + 0.1])
  // Tringle.
  k.add(cylinder(0.11, 0.11, w + 6.4, 16), ink, [x0 + 1.1, WINDOW.y1 + 1.9, zc], [HALF, 0, 0])
  for (const s of [-1, 1]) {
    k.add(sphere(0.26, 20), ink, [x0 + 1.1, WINDOW.y1 + 1.9, zc + s * (w / 2 + 3.3)])
    box(k, ink, [1.1, 0.14, 0.14], [x0 + 0.55, WINDOW.y1 + 1.9, zc + s * (w / 2 + 2.6)])
  }
  // Rebord.
  potted(k, [x0 + 0.75, WINDOW.y0 + 0.04, zc - 4.6], 0.5, '#c77e5b', { leaves: 14, len: 0.95, width: 0.3, stem: 0.15, seed: 22 })
  potted(k, [x0 + 0.75, WINDOW.y0 + 0.04, zc - 3], 0.36, '#e9e2d4', { leaves: 10, len: 0.6, width: 0.3, stem: 0.1, seed: 25 })
  potted(k, [x0 + 0.75, WINDOW.y0 + 0.04, zc + 4.9], 0.56, '#5d7a70', { leaves: 15, len: 1.15, width: 0.4, stem: 0.4, seed: 28 })
  return k.build()
}

/** Mur de droite : bibliothèque et affiches. */
export function rightDecor() {
  const k = new Kit()
  const r = dice(77)
  box(k, themed.trim, [0.16, 1, z1 - z0], [x1 - 0.08, y0 + 0.5, (z0 + z1) / 2])
  const cols = 4
  const rows = 5
  const cw = 3.5
  const ch = 3.56
  const zA = -4.2
  const depth = 3.2
  const xm = x1 - depth / 2 - 0.02
  box(k, themed.wood, [0.1, rows * ch + 0.2, cols * cw + 0.2], [x1 - 0.07, y0 + (rows * ch) / 2, zA + (cols * cw) / 2])
  for (let c = 0; c <= cols; c++) box(k, themed.wood, [depth, rows * ch + 0.24, 0.22], [xm, y0 + (rows * ch) / 2 + 0.12, zA + c * cw])
  for (let l = 0; l <= rows; l++) box(k, themed.wood, [depth, 0.22, cols * cw + 0.22], [xm, y0 + l * ch + 0.12, zA + (cols * cw) / 2])
  for (let c = 0; c < cols; c++)
    for (let l = 0; l < rows; l++) {
      const a = zA + c * cw + 0.16
      const b = a + cw - 0.32
      const m = (a + b) / 2
      const y = y0 + l * ch + 0.24
      const kind = (c * 3 + l * 2 + (c === l ? 1 : 0)) % 6
      if (kind === 0 || kind === 3) books(k, r, a, b - (kind === 3 ? 1.2 : 0), [xm, y, 0], 2.1, 2.7, 'z')
      if (kind === 1) {
        // Panier tressé.
        soft(k, '#b58f62', [2.7, 2.4, 2.8], [xm, y + 1.2, m], 0.2)
        box(k, '#8f6c45', [0.06, 0.24, 1], [xm - 1.38, y + 1.7, m])
      }
      if (kind === 2) {
        books(k, r, a, a + 1.6, [xm, y, 0], 2, 2.4, 'z')
        potted(k, [xm - 0.3, y, b - 0.7], 0.5, pick(['#e9e2d4', '#c77e5b', '#4f6a72'], r), { leaves: 13, len: 0.95, width: 0.36, stem: 0.25, seed: 60 + l * 5 + c })
      }
      if (kind === 3) pile(k, r, [xm - 0.2, y, b - 0.62], 4)
      if (kind === 4) {
        // Vase et boîte.
        k.add(lathe([[0, 0], [0.5, 0], [0.72, 0.5], [0.6, 1.2], [0.28, 1.6], [0.32, 1.9]], 28), pick(['!#d8c7a8', '!#6f8f88', '!#c46f52'], r), [xm - 0.2, y, a + 0.9])
        soft(k, '!#2b3038', [1.6, 0.7, 1.3], [xm - 0.2, y + 0.35, b - 0.85], 0.1)
      }
      if (kind === 5) picture(k, (c + l) % 5, 1.7, 2.2, [xm - 0.4, y + 1.35, m], [0, -HALF, 0.0], '!#e7dfcf')
    }
  // Ruban lumineux au-dessus.
  box(k, diffuserMaterial, [0.1, 0.1, cols * cw], [x1 - 0.2, y0 + rows * ch + 0.4, zA + (cols * cw) / 2])
  k.add(plane(cols * cw, 2.8), halo, [x1 - 0.05, y0 + rows * ch + 1.8, zA + (cols * cw) / 2], [Math.PI, HALF, 0], 1, false)
  for (const [i, z] of [17, 22, 27].entries()) picture(k, [2, 3, 0][i]!, 3.6, 4.8, [x1, 7.2, z], [0, -HALF, 0], i === 1 ? ink : themed.wood)
  return k.build()
}

/** Mur de devant : porte, patères, buffet et miroir. */
export function frontDecor() {
  const k = new Kit()
  const r = dice(19)
  const dx = (DOOR.x0 + DOOR.x1) / 2
  const dw = DOOR.x1 - DOOR.x0
  const dh = DOOR.y1 - y0
  box(k, themed.trim, [DOOR.x0 - 0.7 - x0, 1, 0.16], [(x0 + DOOR.x0 - 0.7) / 2, y0 + 0.5, z1 - 0.08])
  box(k, themed.trim, [x1 - DOOR.x1 - 0.7, 1, 0.16], [(x1 + DOOR.x1 + 0.7) / 2, y0 + 0.5, z1 - 0.08])
  for (const s of [-1, 1]) box(k, themed.trim, [0.75, dh + 0.75, 0.36], [dx + s * (dw / 2 + 0.37), y0 + dh / 2 + 0.37, z1 - 0.1])
  box(k, themed.trim, [dw + 1.5, 0.75, 0.36], [dx, DOOR.y1 + 0.37, z1 - 0.1])
  box(k, themed.accent, [dw, dh, 0.2], [dx, y0 + dh / 2, z1 - 0.05])
  for (const [y, h] of [[y0 + 4.6, 6.6], [y0 + 14.2, 10.4]] as const) k.add(frame(dw - 1.8, h, 0.22, 0.16, 0.05), themed.accent, [dx, y, z1 - 0.18])
  k.add(cylinder(0.32, 0.32, 0.12, 28), brass, [DOOR.x0 + 0.9, y0 + 9.6, z1 - 0.22], [HALF, 0, 0])
  k.add(tube([[0, 0, 0], [0, 0, -0.5], [0.5, 0, -0.62], [1.3, 0, -0.62]], 0.12, 24), brass, [DOOR.x0 + 0.9, y0 + 9.6, z1 - 0.2])
  soft(k, '!#f2efe8', [0.8, 0.8, 0.1], [DOOR.x1 + 1.9, y0 + 10.6, z1 - 0.06], 0.08)
  // Patères, veste et sac.
  soft(k, themed.wood, [6, 0.7, 0.3], [14.5, 6.4, z1 - 0.16], 0.08)
  for (const x of [12.2, 13.7, 15.2, 16.7]) k.add(cylinder(0.1, 0.16, 0.8, 16), brass, [x, 6.4, z1 - 0.6], [HALF, 0, 0])
  soft(k, '#37506b', [2.6, 5.4, 0.9], [12.4, 3.2, z1 - 0.8], 0.42)
  soft(k, '#2d4259', [0.9, 4.6, 0.8], [11.1, 3, z1 - 0.75], 0.36, [0, 0, -0.1])
  soft(k, '#2d4259', [0.9, 4.6, 0.8], [13.7, 3, z1 - 0.75], 0.36, [0, 0, 0.1])
  soft(k, '#b98a4a', [2.3, 2.9, 1.2], [16, 3.1, z1 - 0.9], 0.42)
  k.add(torus(0.8, 0.09, 32, Math.PI), '#8f6a36', [16, 4.6, z1 - 0.8], [0, 0, 0])
  // Buffet.
  const bx = -13.3
  soft(k, themed.wood, [14, 4.6, 3.3], [bx, y0 + 3.2, z1 - 1.75], 0.1)
  for (const x of [-4.6, 0, 4.6]) {
    box(k, themed.trim, [4.3, 3.9, 0.08], [bx + x, y0 + 3.2, z1 - 3.42])
    k.add(sphere(0.16, 16), brass, [bx + x + 1.7, y0 + 3.7, z1 - 3.56])
  }
  for (const x of [-6.3, 6.3]) for (const z of [-0.6, -2.8]) k.add(cylinder(0.16, 0.11, 1, 14), themed.wood, [bx + x, y0 + 0.5, z1 + z])
  const t = y0 + 5.52
  // Platine : le disque tourne, il est posé à part.
  soft(k, themed.wood, [4, 0.6, 3], [bx - 3.6, t + 0.3, z1 - 1.7], 0.08)
  box(k, ink, [3.9, 0.06, 2.9], [bx - 3.6, t + 0.62, z1 - 1.7])
  k.add(cylinder(0.12, 0.14, 0.4, 16), aluminium, [bx - 2, t + 0.8, z1 - 0.8])
  k.add(tube([[0, 0, 0], [-0.1, 0.02, -1], [-0.8, 0, -1.6]], 0.045, 24), aluminium, [bx - 2, t + 0.96, z1 - 0.8])
  k.add(lathe([[0, 0], [0.7, 0], [0.8, 0.5], [0.5, 1.3], [0.16, 1.6], [0.16, 2]], 28), '!#8f5f48', [bx + 4.6, t, z1 - 1.7])
  k.add(cylinder(0.75, 1.15, 1.5, 36, true), lampshade, [bx + 4.6, t + 2.6, z1 - 1.7], [0, 0, 0], 1, false)
  pile(k, r, [bx + 1.6, t, z1 - 1.8], 4)
  potted(k, [bx - 0.4, t, z1 - 1.7], 0.6, '#e6d8c2', { leaves: 16, len: 1.3, width: 0.4, stem: 0.5, seed: 33 })
  // Miroir rond.
  k.add(cylinder(3.1, 3.1, 0.1, 64), mirror, [bx + 0.5, 5.2, z1 - 0.1], [HALF, 0, 0], 1, false)
  k.add(torus(3.1, 0.14, 80), brass, [bx + 0.5, 5.2, z1 - 0.14], [0, 0, 0], 1, false)
  return k.build()
}

/** Ce qui pose au sol : salon, banquette, plantes, guitare. */
export function floorDecor() {
  const k = new Kit()
  const r = dice(3)
  // Tapis.
  soft(k, '#cbbfa9', [20, 0.12, 15], [3, y0 + 0.06, 20], 0.05)
  k.add(plane(20, 15), themed.rug, [3, y0 + 0.125, 20], [-HALF, 0, 0], 1, false)

  // Table basse.
  shadowOf(k, 4.5, 20.5, 9, 9, 0.15)
  k.add(cylinder(3.2, 3.2, 0.26, 72), themed.wood, [4.5, y0 + 3.5, 20.5])
  k.add(cylinder(2.4, 2.4, 0.14, 56), themed.wood, [4.5, y0 + 1.1, 20.5])
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4
    k.add(cylinder(0.16, 0.12, 3.5, 16), themed.wood, [4.5 + Math.cos(a) * 2.4, y0 + 1.75, 20.5 + Math.sin(a) * 2.4], [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12])
  }
  pile(k, r, [3.5, y0 + 3.63, 19.6], 3)
  k.add(cylinder(0.32, 0.28, 0.7, 28), '!#e9e2d4', [5.8, y0 + 4, 19.6])
  k.add(torus(0.2, 0.05, 24), '!#e9e2d4', [6.2, y0 + 4, 19.6])
  // Manette.
  soft(k, '!#f1eee7', [1.5, 0.3, 0.85], [4.9, y0 + 3.84, 21.9], 0.14, [0, 0.5, 0])
  for (const s of [-1, 1]) {
    k.add(sphere(0.36, 20), '!#f1eee7', [4.9 + s * 0.62, y0 + 3.82, 22.1 - s * 0.34], [0, 0.5, 0], [1, 0.8, 1.5])
    k.add(cylinder(0.14, 0.14, 0.16, 16), ink, [4.9 + s * 0.3, y0 + 4.02, 21.95 - s * 0.16])
  }
  k.add(lathe([[0, 0], [0.4, 0], [0.42, 0.5], [0.36, 0.5], [0.34, 0.1]], 24), '!#4f6a72', [6.1, y0 + 3.63, 21.6])

  // Pouf.
  shadowOf(k, -5.5, 21.5, 6.4, 6.4, 0.15)
  k.add(lathe([[0, 0], [1.6, 0], [2.05, 0.4], [2.1, 1.2], [2, 2.1], [1.5, 2.6], [0, 2.7]], 48), themed.cushion, [-5.5, y0 + 0.05, 21.5])

  // Canapé, tourné vers le bureau et la fenêtre.
  shadowOf(k, 18.4, 21.9, 13, 21)
  soft(k, themed.sofa, [8.2, 1.7, 16.6], [18.2, y0 + 2, 21.9], 0.3)
  for (const s of [-1, 1]) {
    soft(k, themed.sofa, [6.5, 1.5, 7.5], [17, y0 + 3.5, 21.9 + s * 3.82], 0.55)
    soft(k, themed.sofa, [1.7, 3.9, 7.3], [20.2, y0 + 5.8, 21.9 + s * 3.82], 0.62, [0, 0, -0.16])
    soft(k, themed.sofa, [8.4, 3.8, 1.5], [18.1, y0 + 3.4, 21.9 + s * 8.3], 0.6)
    for (const x of [14.6, 21.6]) k.add(cylinder(0.2, 0.13, 1.2, 14), themed.wood, [x, y0 + 0.6, 21.9 + s * 7.4])
  }
  soft(k, themed.sofa, [1.7, 5.6, 16.8], [21.8, y0 + 4.6, 21.9], 0.6)
  soft(k, themed.cushion, [0.9, 2.6, 2.6], [18.7, y0 + 5.4, 15.8], 0.42, [0.2, 0.3, -0.34])
  soft(k, '#e6dcc6', [0.9, 2.3, 2.3], [18.5, y0 + 5.2, 17.9], 0.4, [-0.1, -0.2, -0.4])
  soft(k, themed.cushion, [0.9, 2.5, 2.5], [18.7, y0 + 5.3, 28], 0.42, [-0.2, -0.3, -0.34])
  // Plaid sur l'accoudoir.
  soft(k, '#d9c7a6', [3.4, 0.22, 2.1], [16.6, y0 + 5.36, 30.2], 0.1)
  soft(k, '#d9c7a6', [3.4, 2.6, 0.2], [16.6, y0 + 4.1, 31.1], 0.1)
  soft(k, '#d9c7a6', [3.4, 1.4, 0.2], [16.6, y0 + 4.7, 29.3], 0.1)

  // Lampadaire.
  shadowOf(k, 19.9, 11.7, 4, 4)
  k.add(cylinder(1, 1.06, 0.18, 40), ink, [19.9, y0 + 0.09, 11.7])
  k.add(cylinder(0.08, 0.08, 14.6, 14), ink, [19.9, y0 + 7.4, 11.7])
  k.add(cylinder(1, 1.6, 2, 48, true), lampshade, [19.9, y0 + 15, 11.7], [0, 0, 0], 1, false)
  k.add(sphere(0.42, 20), lampshade, [19.9, y0 + 14.6, 11.7], [0, 0, 0], 1, false)

  // Banquette sous la fenêtre.
  shadowOf(k, -19.4, 10.1, 9, 18)
  soft(k, themed.trim, [5.2, 3.9, 14], [-20.3, y0 + 2, 10.1], 0.1)
  for (const s of [-1.5, -0.5, 0.5, 1.5]) {
    box(k, themed.trim, [0.08, 2.9, 3.2], [-17.68, y0 + 2.1, 10.1 + s * 3.4])
    box(k, brass, [0.16, 0.14, 1], [-17.6, y0 + 2.9, 10.1 + s * 3.4])
  }
  soft(k, themed.sofa, [5.1, 0.9, 13.8], [-20.3, y0 + 4.4, 10.1], 0.34)
  soft(k, themed.cushion, [2.4, 2.4, 0.9], [-21.2, y0 + 5.9, 4.3], 0.4, [0.3, 0.2, 0])
  soft(k, '#e6dcc6', [2.2, 2.2, 0.9], [-20.2, y0 + 5.8, 15.7], 0.4, [-0.3, 0.15, 0.1])
  soft(k, themed.cushion, [2.5, 2.5, 0.9], [-21.6, y0 + 5.9, 16.2], 0.4, [-0.2, 0.3, 0])
  const read = pile(k, r, [-18.9, y0 + 4.86, 13.2], 2)
  k.add(cylinder(0.3, 0.26, 0.6, 24), '!#c46f52', [-18.9, read + 0.3, 13.2])

  // Grande plante, coin gauche.
  shadowOf(k, -19.6, -1.9, 6, 6)
  potted(k, [-19.6, y0, -1.9], 2, '#e2d7c4', { leaves: 22, len: 3.5, width: 1.5, stem: 6.6, seed: 101, spread: 0.62 })
  // Plante de la porte.
  shadowOf(k, 11.7, 30.5, 4, 4)
  potted(k, [11.7, y0, 30.5], 1.3, '#5d7a70', { leaves: 20, len: 3.2, width: 0.55, stem: 1.2, seed: 140, spread: 0.6 })

  // Guitare sur son pied.
  shadowOf(k, -20.4, 22.8, 5, 4)
  k.within([-20.6, y0 + 2.7, 22.8], [0, HALF, 0], (g) =>
    g.within([0, 0, 0], [-0.16, 0, 0], (f) => {
      f.add(guitarBody(), '!#b3743c', [0, 0, 0])
      f.add(cylinder(0.5, 0.5, 0.02, 32), '#241610', [0, 0.75, 0.42], [HALF, 0, 0], 1, false)
      box(f, '!#2a1b12', [1.1, 0.22, 0.1], [0, -0.9, 0.44])
      box(f, '!#3a2619', [0.46, 5.4, 0.22], [0, 4.1, 0.36])
      soft(f, '!#2a1b12', [0.72, 1.3, 0.2], [0, 7.3, 0.28], 0.1)
      for (let i = 0; i < 6; i++) box(f, '!#d8d2c4', [0.012, 7.6, 0.012], [-0.15 + i * 0.06, 2.95, 0.5])
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.add(cylinder(0.06, 0.06, 0.22, 10), aluminium, [s * 0.46, 6.9 + i * 0.36, 0.28], [0, 0, HALF])
    }),
  )
  for (const s of [-1, 1]) k.add(tube([[0, 0, 0], [0.4, 1.3, 0.2 * s], [0.1, 2.4, 0.4 * s]], 0.07, 16), ink, [-21, y0, 22.8 + s * 0.8])
  return k.build()
}

const guitarBody = (() => {
  let made: THREE.BufferGeometry | undefined
  return () => {
    if (made) return made
    const s = new THREE.Shape()
    s.moveTo(0, -2.4)
    s.bezierCurveTo(1.7, -2.4, 2.2, -1.2, 1.8, -0.2)
    s.bezierCurveTo(1.5, 0.5, 1.2, 0.5, 1.25, 1)
    s.bezierCurveTo(1.4, 1.8, 1, 2.3, 0, 2.3)
    s.bezierCurveTo(-1, 2.3, -1.4, 1.8, -1.25, 1)
    s.bezierCurveTo(-1.2, 0.5, -1.5, 0.5, -1.8, -0.2)
    s.bezierCurveTo(-2.2, -1.2, -1.7, -2.4, 0, -2.4)
    made = new THREE.ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 20 })
    made.translate(0, 0, -0.35)
    return made
  }
})()

/** Plafond : lanterne de papier. */
export function topDecor() {
  const k = new Kit()
  k.add(cylinder(0.5, 0.5, 0.16, 24), ink, [3, y1 - 0.08, 20], [0, 0, 0], 1, false)
  k.add(cylinder(0.03, 0.03, 4.4, 8), ink, [3, y1 - 2.2, 20], [0, 0, 0], 1, false)
  k.add(sphere(2.9, 40), lampshade, [3, y1 - 6.6, 20], [0, 0, 0], [1, 0.82, 1], false)
  for (let i = -5; i <= 5; i++) {
    const y = i * 0.4
    k.add(torus(Math.sqrt(Math.max(0.01, 1 - (y / 2.4) ** 2)) * 2.91, 0.014, 56), '#cbbd9f', [3, y1 - 6.6 + y, 20], [HALF, 0, 0], 1, false)
  }
  return k.build()
}
