import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const cache = new Map<string, THREE.BufferGeometry>()
const memo = <G extends THREE.BufferGeometry>(key: string, make: () => G): G => {
  let found = cache.get(key) as G | undefined
  if (!found) {
    found = make()
    cache.set(key, found)
  }
  return found
}

const k = (...n: (number | string)[]) => n.map((x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x)).join(',')

/** Boîte aux arêtes adoucies : la forme de presque tout ce qui est moulé. */
export const roundedBox = (w: number, h: number, d: number, r = 0.04, seg = 3) =>
  memo(`rb:${k(w, h, d, r, seg)}`, () => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2.01, h / 2.01, d / 2.01)))

export const cylinder = (top: number, bottom: number, h: number, seg = 48, open = false) =>
  memo(`cy:${k(top, bottom, h, seg, open ? 1 : 0)}`, () => new THREE.CylinderGeometry(top, bottom, h, seg, 1, open))

export const torus = (r: number, tube: number, seg = 64, arc = Math.PI * 2) =>
  memo(`to:${k(r, tube, seg, arc)}`, () => new THREE.TorusGeometry(r, tube, 14, seg, arc))

export const sphere = (r: number, seg = 32) => memo(`sp:${k(r, seg)}`, () => new THREE.SphereGeometry(r, seg, seg / 2))

export const plane = (w: number, h: number) => memo(`pl:${k(w, h)}`, () => new THREE.PlaneGeometry(w, h))

/** Plaque aux coins arrondis, posée à plat, avec un chanfrein. */
export const slab = (w: number, d: number, h: number, r: number, bevel = 0.02) =>
  memo(`sl:${k(w, d, h, r, bevel)}`, () => {
    const s = new THREE.Shape()
    const x = w / 2 - bevel
    const y = d / 2 - bevel
    const q = Math.min(r, x, y)
    s.moveTo(-x + q, -y)
    s.lineTo(x - q, -y)
    s.quadraticCurveTo(x, -y, x, -y + q)
    s.lineTo(x, y - q)
    s.quadraticCurveTo(x, y, x - q, y)
    s.lineTo(-x + q, y)
    s.quadraticCurveTo(-x, y, -x, y - q)
    s.lineTo(-x, -y + q)
    s.quadraticCurveTo(-x, -y, -x + q, -y)
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - bevel * 2), bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 10 })
    g.rotateX(-Math.PI / 2)
    g.translate(0, bevel, 0)
    return g
  })

/** Dalle courbe : écran large vu de face, courbée autour de la verticale. */
export const bentPanel = (w: number, h: number, depth: number, radius: number) =>
  memo(`bp:${k(w, h, depth, radius)}`, () => {
    const g = new THREE.BoxGeometry(w, h, depth, 64, 1, 1)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const a = pos.getX(i) / radius
      const r = radius - pos.getZ(i)
      pos.setXYZ(i, Math.sin(a) * r, pos.getY(i), radius - Math.cos(a) * r)
    }
    g.computeVertexNormals()
    return g
  })

/** Touche de clavier : plus étroite en haut qu'en bas. */
export const keycap = (w: number, d: number, h: number) =>
  memo(`kc:${k(w, d, h)}`, () => {
    const g = new RoundedBoxGeometry(w, h, d, 2, 0.022)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) + h / 2) / h
      const x = pos.getX(i)
      const z = pos.getZ(i)
      pos.setX(i, x - Math.sign(x) * t * 0.028)
      pos.setZ(i, z - Math.sign(z) * t * 0.026 - t * 0.008)
      // Creux léger sous le doigt.
      if (t > 0.9) pos.setY(i, pos.getY(i) - Math.max(0, 0.012 - x * x * 0.12))
    }
    g.computeVertexNormals()
    return g
  })

/** Coque de souris : un galet, plus haut vers la paume, pincé sur les côtés. */
export const mouseShell = () =>
  memo('mouse', () => {
    const g = new THREE.SphereGeometry(1, 72, 48)
    const pos = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i)
      let y = pos.getY(i)
      const z = pos.getZ(i)
      const e = 0.62
      const sx = Math.sign(x) * Math.abs(x) ** e
      const sz = Math.sign(z) * Math.abs(z) ** 0.86
      const waist = 1 - 0.13 * Math.exp(-((z + 0.02) ** 2) / 0.16)
      x = sx * 0.315 * waist * (z > 0 ? 1.02 : 0.97)
      const hump = 0.4 - 0.12 * z * 0 + 0.07 * Math.cos((z - 0.28) * 1.7)
      y = y > 0 ? Math.abs(y) ** 0.8 * (hump - (z < -0.2 ? (-0.2 - z) * 0.17 : 0)) : -Math.min(0.07, Math.abs(y) * 0.2)
      pos.setXYZ(i, x, y + 0.07, sz * 0.62)
    }
    g.computeVertexNormals()
    return g
  })

/** Pale de ventilateur, vrillée. */
export const fanBlade = (r: number, blades = 7) =>
  memo(`fb:${k(r, blades)}`, () => {
    const list: THREE.BufferGeometry[] = []
    const inner = r * 0.34
    const outer = r * 0.94
    for (let b = 0; b < blades; b++) {
      const g = new THREE.PlaneGeometry(1, 1, 10, 4)
      const pos = g.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) + 0.5
        const v = pos.getY(i) + 0.5
        const rad = inner + (outer - inner) * u
        const spread = (Math.PI * 2) / blades
        const a = b * spread + (v - 0.5) * spread * 0.82 + u * 0.55
        pos.setXYZ(i, Math.cos(a) * rad, Math.sin(a) * rad, (v - 0.5) * r * (0.34 - u * 0.12))
      }
      g.computeVertexNormals()
      list.push(g)
    }
    return mergeSimple(list)
  })

function mergeSimple(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const position: number[] = []
  const normal: number[] = []
  const index: number[] = []
  let base = 0
  for (const g of list) {
    const p = g.attributes.position as THREE.BufferAttribute
    const n = g.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      position.push(p.getX(i), p.getY(i), p.getZ(i))
      normal.push(n.getX(i), n.getY(i), n.getZ(i))
    }
    for (const i of (g.index as THREE.BufferAttribute).array) index.push(i + base)
    base += p.count
    g.dispose()
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  out.setIndex(index)
  return out
}

/** Cadre carré percé d'un rond : châssis de ventilateur. */
export const fanFrame = (size: number, depth: number, hole = 0.47) =>
  memo(`ff:${k(size, depth, hole)}`, () => {
    const s = new THREE.Shape()
    const h = size / 2
    const r = size * 0.09
    s.moveTo(-h + r, -h)
    s.lineTo(h - r, -h)
    s.quadraticCurveTo(h, -h, h, -h + r)
    s.lineTo(h, h - r)
    s.quadraticCurveTo(h, h, h - r, h)
    s.lineTo(-h + r, h)
    s.quadraticCurveTo(-h, h, -h, h - r)
    s.lineTo(-h, -h + r)
    s.quadraticCurveTo(-h, -h, -h + r, -h)
    const c = new THREE.Path()
    c.absarc(0, 0, size * hole, 0, Math.PI * 2, true)
    s.holes.push(c)
    // Trous de vis dans les quatre coins, comme sur un vrai cadre.
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const screw = new THREE.Path()
      screw.absarc(x! * size * 0.41, y! * size * 0.41, size * 0.032, 0, Math.PI * 2, true)
      s.holes.push(screw)
    }
    const g = new THREE.ExtrudeGeometry(s, { depth: depth - 0.02, bevelEnabled: true, bevelSize: 0.01, bevelThickness: 0.01, bevelSegments: 2, curveSegments: 40 })
    g.translate(0, 0, -depth / 2 + 0.01)
    return g
  })

/** Panneau rectangulaire évidé : cadre de vitre, façade. */
export const frame = (w: number, h: number, border: number, depth: number, r = 0.08) =>
  memo(`fr:${k(w, h, border, depth, r)}`, () => {
    const rect = (path: THREE.Path, x: number, y: number, q: number) => {
      path.moveTo(-x + q, -y)
      path.lineTo(x - q, -y)
      path.quadraticCurveTo(x, -y, x, -y + q)
      path.lineTo(x, y - q)
      path.quadraticCurveTo(x, y, x - q, y)
      path.lineTo(-x + q, y)
      path.quadraticCurveTo(-x, y, -x, y - q)
      path.lineTo(-x, -y + q)
      path.quadraticCurveTo(-x, -y, -x + q, -y)
    }
    const s = new THREE.Shape()
    rect(s, w / 2, h / 2, r)
    const hole = new THREE.Path()
    rect(hole, w / 2 - border, h / 2 - border, Math.max(0.01, r - border * 0.5))
    s.holes.push(hole)
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 })
    g.translate(0, 0, -depth / 2)
    return g
  })

export const tube = (points: [number, number, number][], radius: number, seg = 48) =>
  memo(`tu:${k(radius, seg, ...points.flat())}`, () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), seg, radius, 12, false))

/** Profil tourné autour de l'axe vertical. */
export const lathe = (points: [number, number][], seg = 48) =>
  memo(`la:${k(seg, ...points.flat())}`, () => new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), seg))
