import * as THREE from 'three'
import type { RoomStyle } from '../state/comfort'
import { fabric } from './materials'
import { floorTexture, plasterTexture, rugTexture, weaveTexture, woodTexture } from './textures'

type Part = 'wall' | 'accent' | 'floor' | 'ceiling' | 'trim' | 'wood' | 'sofa' | 'cushion' | 'rug' | 'curtain'

/** [le jour, la nuit] : la nuit, les murs s'assombrissent plus que la lumière seule ne le ferait. */
type Tones = Record<Part | 'background', [string, string]>

const TONES: Record<RoomStyle, Tones> = {
  clair: {
    wall: ['#e6e0d4', '#4a5350'],
    accent: ['#ddd6c7', '#434d4a'],
    floor: ['#f1ebe0', '#6b6d66'],
    ceiling: ['#f3f0e9', '#555b58'],
    trim: ['#f4f1ea', '#6b706c'],
    wood: ['#ffffff', '#b9aa96'],
    sofa: ['#8b9a86', '#6d7a6b'],
    cushion: ['#d58e62', '#b9774f'],
    rug: ['#f3e9d8', '#a39a89'],
    curtain: ['#f3ede0', '#8d8a82'],
    background: ['#eeeae1', '#131a1a'],
  },
  foret: {
    wall: ['#93a48f', '#33413b'],
    accent: ['#6f8571', '#283630'],
    floor: ['#e6d3b7', '#665f50'],
    ceiling: ['#e9ebe2', '#4a524c'],
    trim: ['#eceadf', '#5f665f'],
    wood: ['#e9c79f', '#a78a6a'],
    sofa: ['#c48452', '#95623c'],
    cushion: ['#e9ddc4', '#a89c84'],
    rug: ['#ece0c8', '#938a76'],
    curtain: ['#ece5d4', '#86857a'],
    background: ['#e2e7dd', '#0d1512'],
  },
  minuit: {
    wall: ['#56637d', '#222b3f'],
    accent: ['#3f4c66', '#1a2234'],
    floor: ['#cbbba6', '#57524d'],
    ceiling: ['#dfe3ea', '#3b4252'],
    trim: ['#d7dbe3', '#4b5263'],
    wood: ['#a9815f', '#7d6049'],
    sofa: ['#c2ad8d', '#8b7c66'],
    cushion: ['#c9673f', '#9c5133'],
    rug: ['#a9b2c8', '#566079'],
    curtain: ['#cdd3e0', '#646c80'],
    background: ['#d9dee8', '#0a0f1c'],
  },
}

const PARTS: Part[] = ['wall', 'accent', 'floor', 'ceiling', 'trim', 'wood', 'sofa', 'cushion', 'rug', 'curtain']

const plain = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.9, ...o })

/** Les matières qui changent avec l'ambiance choisie. Une seule de chaque, pour toute la pièce. */
export const themed: Record<Part, THREE.MeshStandardMaterial> = {
  wall: plain({ bumpMap: plasterTexture(), bumpScale: 0.5, roughness: 0.95 }),
  accent: plain({ bumpMap: plasterTexture(), bumpScale: 0.5, roughness: 0.95 }),
  floor: plain({ map: floorTexture(), roughness: 0.6 }),
  ceiling: plain({ roughness: 1 }),
  trim: plain({ roughness: 0.55 }),
  wood: plain({ map: woodTexture('miel'), roughness: 0.6 }),
  sofa: fabric('#8b9a86', weaveTexture(), [9, 9]),
  cushion: fabric('#d58e62', weaveTexture(), [5, 5]),
  rug: plain({ map: rugTexture(), roughness: 1 }),
  curtain: plain({ roughness: 0.95, side: THREE.DoubleSide, emissive: new THREE.Color('#fff3dc'), emissiveIntensity: 0 }),
}

/** 0 : plein jour, 1 : pleine nuit. Une valeur partagée, mise à jour une fois par image. */
export const mood = { night: 0 }

const goal = new THREE.Color()
const dark = new THREE.Color()

/** Fait glisser toutes les teintes vers l'ambiance voulue. `pace` de 1 : tout de suite. */
export function paintRoom(style: RoomStyle, night: number, pace: number, background: THREE.Color) {
  const tones = TONES[style]
  for (const part of PARTS) {
    const [day, evening] = tones[part]
    themed[part].color.lerp(goal.set(day).lerp(dark.set(evening), night), pace)
  }
  background.lerp(goal.set(tones.background[0]).lerp(dark.set(tones.background[1]), night), pace)
  themed.curtain.emissiveIntensity = 0.16 * (1 - night)
}
