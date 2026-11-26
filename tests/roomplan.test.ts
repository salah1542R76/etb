import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Kit, fuse } from '../src/scene/merge'
import { FOOTPRINTS, ROBOT, ROOM, clockHands, facesRoom, robotAt } from '../src/scene/roomplan'

describe('murs qui s’effacent', () => {
  it('tout se voit quand la caméra est dans la pièce', () => {
    expect(facesRoom({ x: 0, y: 4, z: 18 })).toEqual({ back: true, front: true, left: true, right: true, top: true })
  })
  it('le mur entre la caméra et le bureau disparaît', () => {
    expect(facesRoom({ x: 0, y: 4, z: ROOM.z1 + 3 }).front).toBe(false)
    expect(facesRoom({ x: 0, y: 4, z: ROOM.z0 - 3 }).back).toBe(false)
    expect(facesRoom({ x: ROOM.x0 - 3, y: 4, z: 8 }).left).toBe(false)
    expect(facesRoom({ x: ROOM.x1 + 3, y: 4, z: 8 }).right).toBe(false)
    expect(facesRoom({ x: 0, y: ROOM.y1 + 3, z: 8 }).top).toBe(false)
  })
  it('un mur collé à la caméra disparaît aussi, pour ne pas la boucher', () => {
    expect(facesRoom({ x: 0, y: 4, z: ROOM.z1 - 1 }).front).toBe(false)
  })
})

describe('horloge', () => {
  it('donne les angles de l’heure, dans le sens des aiguilles', () => {
    const { hour, minute, second } = clockHands(new Date(2026, 10, 25, 3, 30, 15))
    expect(hour).toBeCloseTo(-((3 + 30 / 60 + 15 / 3600) / 12) * Math.PI * 2)
    expect(minute).toBeCloseTo(-((30 + 15 / 60) / 60) * Math.PI * 2)
    expect(second).toBeCloseTo(-(15 / 60) * Math.PI * 2)
  })
  it('midi et minuit pointent en haut', () => {
    expect(clockHands(new Date(2026, 0, 1, 12, 0, 0)).hour).toBeCloseTo(0)
    expect(clockHands(new Date(2026, 0, 1, 0, 0, 0)).minute).toBeCloseTo(0)
  })
})

describe('robot aspirateur', () => {
  const samples = Array.from({ length: 400 }, (_, i) => robotAt((i / 400) * ROBOT.period))
  it('reste dans la pièce', () => {
    for (const { x, z } of samples) {
      expect(x).toBeGreaterThan(ROOM.x0 + ROBOT.radius)
      expect(x).toBeLessThan(ROOM.x1 - ROBOT.radius)
      expect(z).toBeGreaterThan(ROOM.z0 + ROBOT.radius)
      expect(z).toBeLessThan(ROOM.z1 - ROBOT.radius)
    }
  })
  it('ne traverse aucun meuble', () => {
    for (const { x, z } of samples)
      for (const f of FOOTPRINTS) {
        const dx = Math.max(f.x0 - x, 0, x - f.x1)
        const dz = Math.max(f.z0 - z, 0, z - f.z1)
        expect(Math.hypot(dx, dz), f.name).toBeGreaterThan(ROBOT.radius)
      }
  })
  it('avance sans sauter, et boucle', () => {
    for (let i = 1; i < samples.length; i++) expect(Math.hypot(samples[i]!.x - samples[i - 1]!.x, samples[i]!.z - samples[i - 1]!.z)).toBeLessThan(1)
    const a = robotAt(0)
    const b = robotAt(ROBOT.period)
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.01)
  })
  it('regarde où il va', () => {
    const a = robotAt(10)
    const b = robotAt(10.05)
    const way = Math.atan2(b.x - a.x, b.z - a.z)
    expect(Math.cos(way - a.heading)).toBeGreaterThan(0.99)
  })
})

describe('fusion des formes', () => {
  const red = new THREE.MeshStandardMaterial({ color: 'red' })
  it('réunit ce qui partage une matière en un seul objet', () => {
    const kit = new Kit()
    for (let i = 0; i < 20; i++) kit.add(new THREE.BoxGeometry(1, 1, 1), red, [i * 2, 0, 0])
    const group = kit.build()
    expect(group.children).toHaveLength(1)
    const mesh = group.children[0] as THREE.Mesh
    expect(mesh.material).toBe(red)
    mesh.geometry.computeBoundingBox()
    expect(mesh.geometry.boundingBox!.min.x).toBeCloseTo(-0.5)
    expect(mesh.geometry.boundingBox!.max.x).toBeCloseTo(38.5)
  })
  it('les teintes simples partagent une matière et gardent leur couleur', () => {
    const kit = new Kit()
    kit.add(new THREE.BoxGeometry(1, 1, 1), '#ff0000')
    kit.add(new THREE.SphereGeometry(1, 8, 6), '#0000ff', [4, 0, 0])
    const group = kit.build()
    expect(group.children).toHaveLength(1)
    const color = (group.children[0] as THREE.Mesh).geometry.getAttribute('color')
    expect([color.getX(0), color.getY(0), color.getZ(0)]).toEqual([1, 0, 0])
    const last = color.count - 1
    expect([color.getX(last), color.getY(last), color.getZ(last)]).toEqual([0, 0, 1])
  })
  it('une matière animée peut aussi porter une teinte par forme', () => {
    const leaf = new THREE.MeshStandardMaterial({ vertexColors: true })
    const kit = new Kit()
    kit.add(new THREE.BoxGeometry(1, 1, 1), [leaf, '#00ff00'])
    const mesh = kit.build().children[0] as THREE.Mesh
    expect(mesh.material).toBe(leaf)
    expect(mesh.geometry.getAttribute('color').getY(0)).toBe(1)
  })
  it('emboîte les repères', () => {
    const kit = new Kit()
    kit.within([10, 0, 0], [0, Math.PI / 2, 0], (k) => k.add(new THREE.BoxGeometry(1, 1, 1), red, [0, 0, 5]))
    const mesh = kit.build().children[0] as THREE.Mesh
    mesh.geometry.computeBoundingBox()
    const centre = mesh.geometry.boundingBox!.getCenter(new THREE.Vector3())
    expect(centre.x).toBeCloseTo(15)
    expect(centre.z).toBeCloseTo(0)
  })
  it('sépare ce qui porte une ombre du reste', () => {
    const kit = new Kit()
    kit.add(new THREE.BoxGeometry(1, 1, 1), red, [0, 0, 0], [0, 0, 0], 1, true)
    kit.add(new THREE.BoxGeometry(1, 1, 1), red, [3, 0, 0], [0, 0, 0], 1, false)
    const flags = kit.build().children.map((m) => m.castShadow)
    expect(flags.sort()).toEqual([false, true])
  })
  it('n’abîme pas les formes partagées', () => {
    const shared = new THREE.BoxGeometry(1, 1, 1)
    const before = shared.getAttribute('position').getX(0)
    const kit = new Kit()
    kit.add(shared, red, [50, 0, 0])
    kit.build()
    expect(shared.getAttribute('position').getX(0)).toBe(before)
  })
})

describe('fondre une pièce déjà montée', () => {
  const grey = new THREE.MeshStandardMaterial({ color: 'grey' })
  const blue = new THREE.MeshStandardMaterial({ color: 'blue' })
  const box = () => new THREE.BoxGeometry(1, 1, 1)
  const piece = (material: THREE.Material, x: number, parent: THREE.Object3D) => {
    const m = new THREE.Mesh(box(), material)
    m.position.x = x
    parent.add(m)
    return m
  }

  it('ne laisse qu’un objet par matière, à la bonne place, dans le repère du parent', () => {
    const outer = new THREE.Group()
    outer.position.set(100, 0, 0)
    const root = new THREE.Group()
    root.position.set(0, 5, 0)
    outer.add(root)
    const inner = new THREE.Group()
    inner.position.set(10, 0, 0)
    root.add(inner)
    for (let i = 0; i < 6; i++) piece(i % 2 ? blue : grey, i * 2, inner)
    fuse(root)
    const meshes = root.children.filter((c) => (c as THREE.Mesh).isMesh || c.children.length)
    expect(root.children.flatMap((c) => c.children).length).toBe(2)
    expect(meshes.length).toBeGreaterThan(0)
    const merged = root.children[root.children.length - 1]!.children as THREE.Mesh[]
    for (const m of merged) m.geometry.computeBoundingBox()
    const all = new THREE.Box3()
    for (const m of merged) all.union(m.geometry.boundingBox!)
    expect(all.min.x).toBeCloseTo(9.5)
    expect(all.max.x).toBeCloseTo(20.5)
  })

  it('laisse en place ce qui tourne, ce qui est transparent et ce qui réagit au pointeur', () => {
    const root = new THREE.Group()
    for (let i = 0; i < 4; i++) piece(grey, i * 2, root)
    const rotor = new THREE.Group()
    rotor.userData.live = true
    root.add(rotor)
    const blade = piece(grey, 0, rotor)
    const glass = piece(new THREE.MeshStandardMaterial({ transparent: true }), 9, root)
    const picky = piece(grey, 11, root)
    ;(picky as unknown as { __r3f: object }).__r3f = { handlers: { onClick: () => {} } }
    fuse(root)
    expect(blade.parent).toBe(rotor)
    expect(glass.parent).toBe(root)
    expect(picky.parent).toBe(root)
  })

  it('remet tout comme avant quand on le demande', () => {
    const root = new THREE.Group()
    const made = Array.from({ length: 5 }, (_, i) => piece(grey, i, root))
    const undo = fuse(root)
    expect(made.every((m) => m.parent === null)).toBe(true)
    undo()
    expect(made.every((m) => m.parent === root)).toBe(true)
    expect(root.children).toHaveLength(5)
  })

  it('ne touche pas à une seule forme isolée, ni à une forme retournée', () => {
    const root = new THREE.Group()
    const alone = piece(grey, 0, root)
    fuse(root)
    expect(alone.parent).toBe(root)
    const flipped = new THREE.Group()
    const a = piece(grey, 0, flipped)
    const b = piece(grey, 2, flipped)
    b.scale.x = -1
    fuse(flipped)
    expect(b.parent).toBe(flipped)
    expect(a.parent).toBe(flipped)
  })
})
