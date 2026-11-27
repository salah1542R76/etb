import * as THREE from 'three'
import { describe, expect, test } from 'vitest'
import { facets, lod } from '../src/scene/detail'
import { box, cylinder, edgeSegments, fanRotor, roundedBox, strip } from '../src/scene/shapes'
import { fuse, strays } from '../src/scene/merge'

const triangles = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3

describe('facettes selon l’appareil', () => {
  test('ordinateur : inchangé', () => {
    for (const n of [6, 12, 48, 64]) expect(facets(n, false)).toBe(n)
  })

  test('appareil modeste : moitié moins, sans descendre sous le plancher ni dépasser l’original', () => {
    expect(facets(48, true)).toBe(24)
    expect(facets(64, true)).toBe(32)
    expect(facets(12, true)).toBe(8)
    expect(facets(6, true)).toBe(6)
    expect(facets(12, true, 6)).toBe(6)
  })

  test('hors navigateur (tests, rendu serveur) : niveau ordinateur', () => {
    expect(lod(48)).toBe(48)
    expect(triangles(cylinder(1, 1, 1, 48))).toBe(triangles(new THREE.CylinderGeometry(1, 1, 1, 48)))
  })
})

describe('peignes de contacts', () => {
  test('PCI Express x16 : 11 puis 71 contacts au pas de 1 mm, détrompeur entre les deux', () => {
    const [a, b] = edgeSegments([11, 71], 0.01, 0.02)
    expect(a![0]).toBe(0)
    expect(a![1]).toBeCloseTo(0.11)
    expect(b![0]).toBeCloseTo(0.13)
    expect(b![1]).toBeCloseTo(0.71)
    // 84 mm en tout : la longueur du connecteur que dessinait déjà la carte (0,85).
    expect(b![0] + b![1]).toBeCloseTo(0.84)
  })

  test('M.2 clé M : la clé occupe les positions 59 à 66 sur 75', () => {
    const unit = 1 / 75
    const [a, b] = edgeSegments([58, 9], unit, 8 * unit)
    expect(a![1]).toBeCloseTo(58 / 75)
    expect(b![0]).toBeCloseTo(66 / 75)
    expect(b![0] + b![1]).toBeCloseTo(1)
  })

  test('les groupes ne se chevauchent jamais', () => {
    const segs = edgeSegments([3, 5, 2], 0.5, 0.25)
    for (let i = 1; i < segs.length; i++) expect(segs[i]![0]).toBeGreaterThan(segs[i - 1]![0] + segs[i - 1]![1])
  })

  test('bande de contacts : une unité de texture par contact, sur toute la longueur', () => {
    const g = strip(0.03, 0.03, 0.71, 0.01)
    const u = g.getAttribute('uv') as THREE.BufferAttribute
    let lo = Infinity
    let hi = -Infinity
    for (let i = 0; i < u.count; i++) {
      lo = Math.min(lo, u.getX(i))
      hi = Math.max(hi, u.getX(i))
    }
    expect(lo).toBeCloseTo(0)
    expect(hi).toBeCloseTo(71)
  })
})

describe('formes bon marché', () => {
  test('rotor : pales et moyeu en une seule forme, indices valides', () => {
    const g = fanRotor(0.45, 0.12, 9)
    const count = g.getAttribute('position').count
    const index = g.index!.array
    let max = 0
    for (const i of index) max = Math.max(max, i)
    expect(max).toBeLessThan(count)
    // 9 pales de 10 × 4 carreaux, plus le moyeu tourné.
    expect(triangles(g)).toBeGreaterThan(9 * 80)
    expect(triangles(g)).toBeLessThan(2000)
  })

  test('rotor : les pales restent dans le cadre et le moyeu au centre', () => {
    const g = fanRotor(0.5, 0.2, 7)
    g.computeBoundingBox()
    const b = g.boundingBox!
    expect(Math.max(b.max.x, -b.min.x, b.max.y, -b.min.y)).toBeLessThanOrEqual(0.5)
  })

  test('une vis ou un composant coûte douze triangles, bien moins qu’une boîte arrondie', () => {
    expect(triangles(box(0.02, 0.02, 0.02))).toBe(12)
    expect(triangles(roundedBox(0.02, 0.02, 0.02, 0.005))).toBeGreaterThan(100)
  })
})

describe('regroupement des formes', () => {
  const material = new THREE.MeshStandardMaterial()
  const piece = () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material)

  test('une forme ajoutée après coup sous un modèle fondu est comptée, pas avant', () => {
    const scene = new THREE.Group()
    const model = new THREE.Group()
    scene.add(model)
    model.add(piece(), piece(), piece())
    const undo = fuse(model)
    expect(model.children).toHaveLength(1)
    expect(strays(scene)).toBe(0)
    // Ce que faisait un détail reconstruit à chaque changement du bureau.
    model.add(piece())
    expect(strays(scene)).toBe(1)
    undo()
    expect(strays(scene)).toBe(0)
    expect(model.children).toHaveLength(4)
  })
})
