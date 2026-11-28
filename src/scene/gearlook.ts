import type { Gear } from '../core/model'

/**
 * Ce qui distingue deux modèles à l'œil, en 3D : matière, lumière, forme, pied.
 * Ce sont des silhouettes reconnaissables par gamme, pas des copies des produits.
 */

/** Le prix le plus bas du catalogue : il situe la gamme. */
export const priceOf = (gear: Gear) => Math.min(...Object.values(gear.offers).map((o) => o!.price))

/** « souris-da » devient « da » : les identifiants du catalogue commencent par leur catégorie. */
const short = (gear: Gear) => gear.id.slice(gear.category.length + 1)

// --- Claviers.

export interface KeyboardLook {
  /** aucune ; zone : un filet autour du boîtier ; touches : chaque touche éclairée d'une couleur ; arcenciel : dégradé touche par touche. */
  light: 'aucune' | 'zone' | 'touches' | 'arcenciel'
  /** Touches plates (clavier fin). */
  flat: boolean
  /** Plaque en métal brossé au lieu du plastique. */
  metal: boolean
  /** Boîtier d'entrée de gamme : bords épais. */
  chunky: boolean
  /** Réglage rond en haut à droite, molette couchée, ou barre tactile sur le côté. */
  control: 'aucun' | 'bouton' | 'rouleau' | 'barre'
  /** Repose-poignet. */
  rest: boolean
  /** Couleur des touches mises en avant (Échap, Entrée). */
  accent: string
}

const KEYBOARD_ACCENT: Record<string, string> = { Razer: '#3fbf3f', Corsair: '#e0c13a', Asus: '#c4342f', Aula: '#5f8fc4', 'The G-Lab': '#d97a2e', 'Cooler Master': '#7a5cc4', Logitech: '#3f7fa8' }
const KEYBOARD_EXTRA: Record<string, Partial<KeyboardLook>> = {
  ornata: { light: 'zone', rest: true },
  mk770: { control: 'bouton' },
  f75: { control: 'bouton' },
  k70tkl: { control: 'bouton' },
  g915: { flat: true, control: 'rouleau' },
  mxkeys: { flat: true, metal: true, accent: '#8d9296' },
  falchion: { control: 'barre' },
  'gprox-w': { control: 'rouleau' },
}

export function keyboardLook(gear: Gear): KeyboardLook {
  const price = priceOf(gear)
  return {
    light: !gear.rgb ? 'aucune' : price < 60 ? 'zone' : price < 80 ? 'touches' : 'arcenciel',
    flat: false,
    metal: price >= 90,
    chunky: price < 35,
    control: 'aucun',
    rest: false,
    accent: price < 20 ? '#3a3e42' : (KEYBOARD_ACCENT[gear.brand] ?? '#3f9a72'),
    ...KEYBOARD_EXTRA[short(gear)],
  }
}

// --- Souris.

export interface MouseLook {
  /** Largeur, hauteur, longueur : 1 est la forme de référence. */
  size: [number, number, number]
  /** Position de la bosse, vers l'arrière (positif) ou le milieu (négatif). */
  hump: number
  /** Pincement des flancs. */
  waist: number
  /** Penchée pour une main verticale. */
  vertical: boolean
  /** Repose-pouce sur le flanc gauche. */
  thumb: boolean
  sideButtons: number
  /** Molette latérale pour le pouce. */
  thumbWheel: boolean
  /** Coque ajourée. */
  holes: boolean
  /** aucune ; logo : le dos et la molette ; contour : en plus un filet tout autour de la base. */
  light: 'aucune' | 'logo' | 'contour'
  accent: string
}

const MOUSE: MouseLook = { size: [1, 1, 1], hump: 0.28, waist: 0.13, vertical: false, thumb: false, sideButtons: 2, thumbWheel: false, holes: false, light: 'aucune', accent: '#6d7377' }
const MOUSE_SHAPE: Record<string, Partial<MouseLook>> = {
  b110: { size: [0.9, 0.78, 0.86], hump: 0.1, waist: 0.04, sideButtons: 0 },
  g203: { size: [0.94, 0.86, 0.92], waist: 0.06, accent: '#3f7fa8' },
  g502hero: { size: [1.08, 0.96, 1.08], hump: 0.12, waist: 0.2, thumb: true, sideButtons: 5, accent: '#3f7fa8' },
  m55w: { size: [0.95, 0.9, 0.98], waist: 0.1, accent: '#e0c13a' },
  mxvertical: { size: [0.95, 1.55, 0.98], hump: 0.05, waist: 0.05, vertical: true, thumb: true },
  'sabre-v2': { size: [0.92, 0.82, 0.95], hump: 0.34, waist: 0.17, accent: '#e0c13a' },
  mxmaster4: { size: [1.2, 1.28, 1.06], hump: -0.02, waist: 0.03, thumb: true, thumbWheel: true, accent: '#9aa3a8' },
  mx3s: { size: [1.16, 1.2, 1.04], hump: 0.04, waist: 0.05, thumb: true, thumbWheel: true, sideButtons: 1, accent: '#8a8f93' },
  da: { size: [1.05, 1.08, 1.14], hump: 0.4, waist: 0.19, accent: '#3fbf3f' },
  g305: { size: [0.92, 1.02, 0.9], hump: 0.18, waist: 0.07, accent: '#3f7fa8' },
  x3: { size: [0.9, 0.84, 0.9], hump: 0.3, waist: 0.15, accent: '#d9463f' },
  basilisk: { size: [1.08, 1.02, 1.08], hump: 0.22, waist: 0.17, thumb: true, sideButtons: 3, accent: '#3fbf3f' },
  aerox5: { size: [1, 0.94, 1.04], waist: 0.14, holes: true, sideButtons: 5, accent: '#d97a2e' },
  g309: { size: [0.98, 0.98, 0.97], hump: 0.24, waist: 0.09, accent: '#3f7fa8' },
  dav3: { size: [1.02, 1.04, 1.12], hump: 0.38, waist: 0.2, accent: '#3fbf3f' },
  g502x: { size: [1.1, 0.98, 1.1], hump: 0.1, waist: 0.22, thumb: true, sideButtons: 4, accent: '#9aa3a8' },
  harpe: { size: [0.94, 0.88, 0.97], hump: 0.32, waist: 0.12, accent: '#c4342f' },
  'dex-w': { size: [1, 0.92, 1.06], hump: 0.36, waist: 0.1, accent: '#3f7fa8' },
}

export function mouseLook(gear: Gear): MouseLook {
  const light = !gear.rgb ? 'aucune' : priceOf(gear) >= 25 ? 'contour' : 'logo'
  return { ...MOUSE, light, ...MOUSE_SHAPE[short(gear)] }
}

// --- Écrans.

export interface ScreenLook {
  /** Bord autour de la dalle, et bandeau sous elle. */
  bezel: number
  chin: number
  /** plat : galette d'entrée de gamme ; carre : pied de bureau ; v : pied de jeu ; trepied : trois branches ; lame : pied métal fin ; pro : socle d'esport avec œillères. */
  foot: 'plat' | 'carre' | 'v' | 'trepied' | 'lame' | 'pro'
  /** Dalle très fine avec un bloc à l'arrière (OLED). */
  slim: boolean
  /** Anneau lumineux au dos, qui se reflète sur le mur. */
  rearLight: boolean
  accent: string
  /** Rayon de courbure : plus petit, plus courbé. */
  radius: number
}

const SCREEN_ACCENT: Record<string, string> = { Asus: '#c4342f', MSI: '#b3302b', BenQ: '#d9463f', AOC: '#b83a34', Gigabyte: '#e07b2a' }
const OFFICE = ['27up850', 's2725qs', 'mp243xw']
const TRIPOD = ['pg27ucwm', 'pg32', 'xg27ucsr']

export function screenLook(gear: Gear): ScreenLook {
  const price = priceOf(gear)
  const oled = gear.shape.panel === 'oled'
  const cheap = price < 130
  const foot: ScreenLook['foot'] = short(gear) === 'xl2546x' ? 'pro' : TRIPOD.includes(short(gear)) ? 'trepied' : OFFICE.includes(short(gear)) ? 'carre' : oled ? 'lame' : cheap ? 'plat' : 'v'
  return {
    bezel: oled ? 0.025 : cheap ? 0.1 : 0.05,
    chin: oled ? 0.07 : cheap ? 0.26 : 0.13,
    foot,
    slim: oled,
    rearLight: price >= 330 && !OFFICE.includes(short(gear)),
    accent: SCREEN_ACCENT[gear.brand] ?? '#8f979c',
    radius: short(gear) === 'g91sd' ? 11 : short(gear) === 'c34g55' ? 8.5 : 15,
  }
}
