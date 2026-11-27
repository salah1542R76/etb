import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { V3 } from './layout'

/** Matières à teinte libre : la couleur est dans les points, une seule matière sert à tout. */
export const matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 })
export const satin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38 })

/** Une matière, une teinte (`#rrggbb` mat, `!#rrggbb` satiné), ou une matière à points colorés avec sa teinte. */
export type Skin = THREE.Material | string | [THREE.Material, string]

interface Pile {
  material: THREE.Material
  cast: boolean
  receive: boolean
  shapes: THREE.BufferGeometry[]
}

const spot = new THREE.Matrix4()
const where = new THREE.Vector3()
const turned = new THREE.Quaternion()
const size = new THREE.Vector3()
const euler = new THREE.Euler()

const compose = (at: V3, turn: V3, scale: number | V3) =>
  spot.compose(where.set(...at), turned.setFromEuler(euler.set(...turn)), typeof scale === 'number' ? size.setScalar(scale) : size.set(...scale))

/** Assemble des dizaines de formes fixes en quelques objets : la carte graphique dessine bien plus vite. */
export class Kit {
  private piles = new Map<string, Pile>()
  private frame = new THREE.Matrix4()

  add(shape: THREE.BufferGeometry, skin: Skin, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: number | V3 = 1, cast = true): this {
    const tint = typeof skin === 'string' ? skin : Array.isArray(skin) ? skin[1] : undefined
    const material = typeof skin === 'string' ? (skin.startsWith('!') ? satin : matte) : Array.isArray(skin) ? skin[0] : skin
    return this.put(shape, material, compose(at, turn, scale).premultiply(this.frame), cast, true, tint)
  }

  /** Ajoute une forme déjà placée par une matrice. */
  put(shape: THREE.BufferGeometry, material: THREE.Material, matrix: THREE.Matrix4, cast: boolean, receive: boolean, tint?: string): this {
    const key = `${material.uuid}:${cast}:${receive}`
    const pile = this.piles.get(key) ?? { material, cast, receive, shapes: [] }
    this.piles.set(key, pile)

    const source = shape.index ? shape.toNonIndexed() : shape.clone()
    const copy = new THREE.BufferGeometry()
    const count = source.getAttribute('position').count
    for (const name of ['position', 'normal', 'uv'] as const) {
      const found = source.getAttribute(name) as THREE.BufferAttribute | undefined
      copy.setAttribute(name, found ?? new THREE.Float32BufferAttribute(new Float32Array(count * (name === 'uv' ? 2 : 3)), name === 'uv' ? 2 : 3))
    }
    if (tint) {
      const c = new THREE.Color(tint.replace('!', ''))
      const colors = new Float32Array(count * 3)
      for (let i = 0; i < count; i++) c.toArray(colors, i * 3)
      copy.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    }
    copy.applyMatrix4(matrix)
    pile.shapes.push(copy)
    return this
  }

  /** Place une suite de formes dans un repère à part. */
  within(at: V3, turn: V3, fill: (kit: this) => void): this {
    const before = this.frame.clone()
    this.frame.multiply(compose(at, turn, 1).clone())
    fill(this)
    this.frame.copy(before)
    return this
  }

  build(): THREE.Group {
    const group = new THREE.Group()
    for (const { material, cast, receive, shapes } of this.piles.values()) {
      const mesh = new THREE.Mesh(mergeGeometries(shapes), material)
      for (const s of shapes) s.dispose()
      mesh.castShadow = cast
      mesh.receiveShadow = receive
      mesh.matrixAutoUpdate = false
      group.add(mesh)
    }
    this.piles.clear()
    return group
  }
}

const inverse = new THREE.Matrix4()
const relative = new THREE.Matrix4()
const handled = (o: THREE.Object3D) => Object.keys((o as unknown as { __r3f?: { handlers?: object } }).__r3f?.handlers ?? {}).length > 0

/** Une forme fixe, opaque, sans rôle particulier : on peut la fondre dans les autres. */
function mergeable(o: THREE.Object3D): o is THREE.Mesh {
  const m = o as THREE.Mesh
  if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || (m as THREE.SkinnedMesh).isSkinnedMesh) return false
  const material = m.material
  if (Array.isArray(material) || material.transparent || (material as THREE.MeshStandardMaterial).vertexColors) return false
  if (m.renderOrder !== 0 || !m.frustumCulled || m.raycast !== THREE.Mesh.prototype.raycast || handled(m)) return false
  return !!m.geometry.getAttribute('position') && !m.geometry.morphAttributes.position
}

/**
 * Fond toutes les formes fixes sous `root` en quelques objets, une par matière.
 * Reste libre : tout ce qui est marqué `userData.live` (pièces qui tournent ou glissent), le transparent,
 * ce qui réagit au pointeur. Renvoie la fonction qui remet les choses comme avant.
 */
export function fuse(root: THREE.Object3D): () => void {
  const taken = loose(root).map((mesh) => ({ mesh, parent: mesh.parent! }))
  if (taken.length < 2) return () => {}
  const kit = new Kit()
  for (const { mesh } of taken) {
    relative.multiplyMatrices(inverse, mesh.matrixWorld)
    kit.put(mesh.geometry, mesh.material as THREE.Material, relative, mesh.castShadow, mesh.receiveShadow)
  }
  const merged = kit.build()
  for (const { mesh } of taken) mesh.removeFromParent()
  root.add(merged)
  root.userData.merged = merged
  return () => {
    delete root.userData.merged
    merged.removeFromParent()
    for (const child of merged.children) (child as THREE.Mesh).geometry.dispose()
    for (const { mesh, parent } of taken) parent.add(mesh)
  }
}

/** Formes que `fuse` prendrait sous `root`, en sautant ce qu'il a déjà fondu. Laisse `inverse` sur le repère de `root`. */
function loose(root: THREE.Object3D): THREE.Mesh[] {
  root.updateWorldMatrix(true, true)
  inverse.copy(root.matrixWorld).invert()
  const found: THREE.Mesh[] = []
  const walk = (o: THREE.Object3D) => {
    if ((o !== root && o.userData.live) || !o.visible || o === root.userData.merged) return
    if (o !== root && mergeable(o) && o.parent) {
      relative.multiplyMatrices(inverse, o.matrixWorld)
      // Une forme en miroir retournerait ses faces une fois fondue : elle reste à part.
      if (relative.determinant() > 0) found.push(o)
    }
    for (const child of o.children) walk(child)
  }
  walk(root)
  return found
}

/**
 * Formes apparues après coup sous un modèle déjà fondu : chacune coûte un appel de dessin de plus.
 * Doit rester à 0 ; un détail reconstruit sans que le modèle change en ajoute (sonde de développement).
 */
export function strays(scene: THREE.Object3D): number {
  const roots: THREE.Object3D[] = []
  scene.traverse((o) => o.userData.merged && roots.push(o))
  return roots.reduce((n, root) => n + loose(root).length, 0)
}
