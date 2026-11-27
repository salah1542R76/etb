import * as THREE from 'three'
import type { Glow } from '../state/workspace'
import { contactTexture, sheenTexture } from './textures'

const cache = new Map<string, THREE.Material>()
const memo = <M extends THREE.Material>(key: string, make: () => M): M => {
  let found = cache.get(key) as M | undefined
  if (!found) {
    found = make()
    cache.set(key, found)
  }
  return found
}

interface Finish {
  color: string
  roughness?: number
  metalness?: number
  clearcoat?: number
  map?: THREE.Texture
  bumpMap?: THREE.Texture
  bumpScale?: number
  env?: number
}

export const solid = (key: string, f: Finish) =>
  memo(`solid:${key}`, () => {
    const m = new THREE.MeshPhysicalMaterial({
      color: f.color,
      roughness: f.roughness ?? 0.5,
      metalness: f.metalness ?? 0,
      clearcoat: f.clearcoat ?? 0,
      clearcoatRoughness: 0.3,
      envMapIntensity: f.env ?? 1,
    })
    if (f.map) m.map = f.map
    if (f.bumpMap) {
      m.bumpMap = f.bumpMap
      m.bumpScale = f.bumpScale ?? 1
    }
    return m
  })

/** Plastique et métal, en clair ou en foncé, selon l'article. */
export const shell = (white: boolean) =>
  solid(`shell:${white}`, white ? { color: '#e0ded8', roughness: 0.42, clearcoat: 0.25 } : { color: '#2a2d30', roughness: 0.4, clearcoat: 0.3 })
export const shellSoft = (white: boolean) =>
  solid(`soft:${white}`, white ? { color: '#c9c7c0', roughness: 0.72 } : { color: '#383c40', roughness: 0.66 })
export const shellDeep = (white: boolean) =>
  solid(`deep:${white}`, white ? { color: '#bfbdb6', roughness: 0.6 } : { color: '#17191b', roughness: 0.55 })
export const steel = (white: boolean) =>
  solid(`steel:${white}`, white ? { color: '#dcdad4', roughness: 0.36, metalness: 0.3 } : { color: '#34383b', roughness: 0.38, metalness: 0.45 })

export const aluminium = solid('alu', { color: '#c9ccce', roughness: 0.3, metalness: 0.9 })
export const brushed = solid('brushed', { color: '#a9adb0', roughness: 0.42, metalness: 0.85 })
export const copper = solid('copper', { color: '#c88158', roughness: 0.28, metalness: 0.95 })
export const gold = solid('gold', { color: '#d9b65b', roughness: 0.3, metalness: 0.9 })
export const rubber = solid('rubber', { color: '#191a1c', roughness: 0.92 })
export const chip = solid('chip', { color: '#121416', roughness: 0.35 })

/** Peigne de contacts dorés, rayé par sa texture : sert avec `strip`, une bande par contact. */
export const contacts = () => memo('contacts', () => new THREE.MeshStandardMaterial({ color: '#ffffff', map: contactTexture(), roughness: 0.3, metalness: 0.85 }))

/**
 * Verre trempé du flanc : presque invisible, avec deux reflets obliques peints dans l'opacité
 * pour qu'on sente la vitre sans cacher les pièces. Une seule matière, aucun appel de dessin en plus.
 */
export const paneGlass = (opacity = 0.07) =>
  memo(`pane:${opacity}`, () => {
    const m = new THREE.MeshPhysicalMaterial({ color: '#e3ece9', roughness: 0.03, metalness: 0, transparent: true, opacity, envMapIntensity: 0.9, depthWrite: false })
    m.specularIntensity = 0.7
    m.alphaMap = sheenTexture()
    return m
  })

export const glass = (tint = '#dfe9e6', opacity = 0.14) =>
  memo(`glass:${tint}:${opacity}`, () => {
    const m = new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.04, metalness: 0, transparent: true, opacity, envMapIntensity: 0.7, side: THREE.FrontSide, depthWrite: false })
    m.specularIntensity = 0.6
    return m
  })

// --- Lumières des pièces : une seule matière par teinte, pour les animer toutes d'un coup.

export const GLOW: Record<Exclude<Glow, 'arc'>, string> = { ivoire: '#fff1d6', glacier: '#8fe3ff', rose: '#ff9fc6' }

export const glowMaterial = memo(
  'glow',
  () => new THREE.MeshStandardMaterial({ color: '#111', emissive: new THREE.Color(GLOW.ivoire), emissiveIntensity: 1, roughness: 0.4, toneMapped: false }),
)

/** Diffuseur laiteux : éclairé de l'intérieur, jamais noir quand la lumière est éteinte. */
export const diffuserMaterial = memo(
  'diffuser',
  () => new THREE.MeshPhysicalMaterial({ color: '#f4f4f0', emissive: new THREE.Color(GLOW.ivoire), emissiveIntensity: 0.5, roughness: 0.35, clearcoat: 0.4 }),
)

const hue = new THREE.Color()

export function animateGlow(glow: Glow, night: number, time: number) {
  if (glow === 'arc') hue.setHSL((time * 0.06) % 1, 0.75, 0.62)
  else hue.set(GLOW[glow])
  glowMaterial.emissive.lerp(hue, 0.08)
  diffuserMaterial.emissive.lerp(hue, 0.08)
  glowMaterial.emissiveIntensity = 0.75 + night * 2.1
  diffuserMaterial.emissiveIntensity = 0.16 + night * 1.15
  return glowMaterial.emissive
}

export const decal = (texture: THREE.Texture, key: string) =>
  memo(
    `decal:${key}`,
    () => new THREE.MeshStandardMaterial({ map: texture, transparent: true, roughness: 0.5, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }),
  )

export const printed = (texture: THREE.Texture, key: string, roughness = 0.6) => memo(`printed:${key}`, () => new THREE.MeshStandardMaterial({ map: texture, roughness }))

/** Tôle perforée : trous découpés (alphaTest), pas de transparence à trier contre les vitres, et fusionnable. */
export const perforated = (white: boolean, texture: THREE.Texture, repeat: [number, number]) =>
  memo(`perf:${white}:${repeat}`, () => {
    const alpha = texture.clone()
    alpha.repeat.set(...repeat)
    alpha.needsUpdate = true
    return new THREE.MeshStandardMaterial({ color: white ? '#ecebe5' : '#1a1c1e', alphaMap: alpha, alphaTest: 0.5, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide })
  })

export const fabric = (color: string, weave: THREE.Texture, repeat: [number, number]) =>
  memo(`fabric:${color}:${repeat}`, () => {
    const bump = weave.clone()
    bump.repeat.set(...repeat)
    bump.needsUpdate = true
    return new THREE.MeshStandardMaterial({ color, roughness: 0.94, bumpMap: bump, bumpScale: 0.6 })
  })

export const netting = (color: string, texture: THREE.Texture, repeat: [number, number]) =>
  memo(`net:${color}:${repeat}`, () => {
    const alpha = texture.clone()
    alpha.repeat.set(...repeat)
    alpha.needsUpdate = true
    return new THREE.MeshStandardMaterial({ color, alphaMap: alpha, alphaTest: 0.45, roughness: 0.85, side: THREE.DoubleSide })
  })
