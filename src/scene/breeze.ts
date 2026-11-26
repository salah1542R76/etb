import * as THREE from 'three'

/** L'heure qu'il est pour tout ce qui bouge au vent. Une seule valeur à mettre à jour par image. */
export const breeze = { value: 0 }

const MOVES = {
  // uv.y vaut 0 à l'attache de la feuille, 1 à sa pointe.
  leaf: `
    transformed.x += sin(breeze * 1.1 + position.z * 0.9 + position.y * 0.6) * 0.11 * uv.y;
    transformed.y += sin(breeze * 1.45 + position.x * 1.3) * 0.06 * uv.y;`,
  // uv.y vaut 1 en haut du tissu : seul le bas se balance.
  cloth: `
    float drape = (1.0 - uv.y) * (1.0 - uv.y);
    transformed.x += (sin(breeze * 0.6 + position.z * 0.45) * 0.42 + sin(breeze * 1.3 + position.z * 1.1) * 0.1) * drape;`,
}

/** Fait bouger une matière au vent, sur la carte graphique : rien à recalculer côté processeur. */
export function sway<M extends THREE.Material>(material: M, kind: keyof typeof MOVES): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = breeze
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float breeze;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${MOVES[kind]}`)
  }
  material.customProgramCacheKey = () => `sway:${kind}`
  return material
}

/** Feuillage : teinte par feuille, dans les points. */
export const leafMaterial = sway(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, side: THREE.DoubleSide }), 'leaf')
