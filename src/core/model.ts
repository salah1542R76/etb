/** Vocabulaire commun au navigateur, au serveur et aux tests. */

export const STORES = ['amazon', 'leboncoin', 'aliexpress'] as const
export type Store = (typeof STORES)[number]

/** `releve` : prix neuf lu le 25/11/2026 chez l'ensemble des marchands français. `estime` : ordre de grandeur. */
export type Basis = 'releve' | 'estime'
export interface Offer {
  price: number
  basis: Basis
}
export type Offers = Partial<Record<Store, Offer>>

export const PRICE_DATE = '25/11/2026'

export type Look = 'noir' | 'blanc' | 'neutre'

export interface Item {
  id: string
  brand: string
  name: string
  look: Look
  rgb: boolean
  offers: Offers
  /** Ce qu'on tape dans la recherche d'un magasin. */
  query: string
  /** Une phrase simple : pourquoi cet article plutôt qu'un autre. */
  why: string
}

export const KINDS = ['cpu', 'cooler', 'board', 'ram', 'gpu', 'ssd', 'psu', 'case'] as const
export type Kind = (typeof KINDS)[number]

export type Socket = 'AM4' | 'AM5' | 'LGA1700' | 'LGA1851'
export type RamType = 'DDR4' | 'DDR5'
export type BoardSize = 'ATX' | 'mATX'

export interface Cpu extends Item {
  kind: 'cpu'
  vendor: 'amd' | 'intel'
  socket: Socket
  watts: number
  cores: number
  /** Indices relatifs. Le Ryzen 7 9800X3D vaut 100 en jeu, le Ryzen 9 9900X vaut 100 en calcul. */
  game: number
  work: number
  igpu: boolean
  boxedCooler: boolean
}

export interface Gpu extends Item {
  kind: 'gpu'
  vendor: 'nvidia' | 'amd' | 'intel' | 'integre'
  chip: string
  /** Indice relatif, la RTX 5090 vaut 100. */
  game: number
  work: number
  vram: number
  watts: number
  length: number
  fans: 0 | 2 | 3
  /** Génération de la puce (Blackwell, RDNA 4…), seulement quand elle a été vérifiée. */
  arch?: string
}

export interface Board extends Item {
  kind: 'board'
  socket: Socket
  ram: RamType
  size: BoardSize
  wifi: boolean
  /** 1 entrée de gamme, 4 très haut de gamme. */
  tier: 1 | 2 | 3 | 4
}

export interface Ram extends Item {
  kind: 'ram'
  type: RamType
  gb: 16 | 32 | 64
  mhz: number
  sticks: 2 | 4
}

export interface Ssd extends Item {
  kind: 'ssd'
  gb: 500 | 1000 | 2000 | 4000
  gen: 3 | 4 | 5
}

export interface Psu extends Item {
  kind: 'psu'
  watts: number
  tier: 1 | 2 | 3
  modular: boolean
}

export interface Case extends Item {
  kind: 'case'
  fits: BoardSize[]
  gpuMax: number
  coolerMax: number
  radMax: 240 | 280 | 360
  fans: number
  style: 'vitre' | 'panoramique' | 'bois' | 'silence'
  /** Alimentation et câbles rangés dans une chambre derrière la carte mère : rien ne traîne derrière la vitre. */
  chamber?: boolean
}

export interface Cooler extends Item {
  kind: 'cooler'
  type: 'fourni' | 'air' | 'aio'
  height: number
  rad: 0 | 240 | 280 | 360
  tdp: number
  quiet: 0 | 1 | 2 | 3
  /** Écran sur la pompe. */
  lcd?: boolean
  /** Deux tours et deux ventilateurs. */
  dual?: boolean
}

export type Part = Cpu | Gpu | Board | Ram | Ssd | Psu | Case | Cooler
export type PartOf<K extends Kind> = Extract<Part, { kind: K }>
export type BuildParts = { [K in Kind]: PartOf<K> }

export const CATEGORIES = [
  'ecran',
  'clavier',
  'souris',
  'tapis',
  'casque',
  'micro',
  'webcam',
  'enceintes',
  'bureau',
  'chaise',
  'bras',
  'lampe',
] as const
export type Category = (typeof CATEGORIES)[number]

export interface Gear extends Item {
  category: Category
  /** Classement maison dans sa catégorie, de 1 à 100. Jamais affiché comme une note. */
  rank: number
  /** Caractéristiques courtes montrées à la personne. */
  facts: string[]
  shape: GearShape
}

/** Ce que la scène 3D a besoin de savoir pour dessiner l'objet. */
export interface GearShape {
  /** Diagonale de l'écran en pouces. */
  inches?: number
  ultrawide?: boolean
  res?: Resolution
  curved?: boolean
  layout?: '60' | '75' | 'tkl' | 'full'
  wireless?: boolean
  arm?: boolean
  standing?: boolean
  width?: number
  wood?: boolean
  mesh?: boolean
  strip?: boolean
  bar?: boolean
  double?: boolean
  large?: boolean
  // --- Écran précis (ajout) : fiches constructeur, absentes quand on ne les a pas vérifiées.
  /** Fréquence maximale annoncée, surcadençage compris. */
  hz?: number
  panel?: Panel
  /** Temps de réponse gris à gris annoncé, en millisecondes (jamais le chiffre MPRT). */
  ms?: number
}

export type Usage = 'jeux' | 'esport' | 'stream' | 'creation' | 'rendu3d' | 'bureau' | 'ia'
export type Resolution = '1080p' | '1440p' | '4k'
export type ColorWish = 'indifferent' | 'noir' | 'blanc'
export type RgbWish = 'indifferent' | 'oui' | 'non'

export interface Prefs {
  budget: number
  gearBudget: number
  usage: Usage
  resolution: Resolution
  gpuBrand: 'indifferent' | 'nvidia' | 'amd' | 'intel'
  cpuBrand: 'indifferent' | 'amd' | 'intel'
  color: ColorWish
  rgb: RgbWish
  quiet: boolean
  compact: boolean
  wifi: boolean
  /** Refroidissement voulu : liquide (watercooling, AIO) ou à air. */
  cooling: 'indifferent' | 'liquide' | 'air'
  minRam: 16 | 32 | 64
  minStorage: 500 | 1000 | 2000
  stores: Store[]
  // shortcut: brands, avoidBrands, gpuChip et wireless ne passent ni dans l'adresse ni dans la sauvegarde (share.ts) ; les y ajouter s'il faut les garder après rechargement. L'écran voulu, lui, y passe.
  /** Marques voulues par pièce ou accessoire. `all` : sans pièce précise, un léger bonus partout. */
  brands: BrandWish
  /** Marques à éviter partout. */
  avoidBrands: string[]
  /** Puce graphique voulue, telle qu'écrite dans le catalogue (« RTX 5070 »), vide si indifférent. */
  gpuChip: string
  /** Écran voulu : taille, dalle, forme. */
  screen: ScreenWish
  /** Souris, clavier et casque sans fil de préférence. */
  wireless: boolean
  // --- Esthétique (ajout) : éteinte par défaut, elle ne change alors rien au choix ni aux empreintes.
  /** Priorité à l'esthétique : les goûts pèsent plus lourd, sans dépasser le budget ni casser la compatibilité. */
  aesthetic: boolean
  /** Style visé quand l'esthétique est prioritaire. */
  style: Style
  // --- Déjà à toi (owned.ts) : début
  /** Pièces et accessoires que la personne a déjà : modèle du catalogue ou pièce générique (« x- »). Gratuits, hors budget. */
  owned?: Owned
  // --- Déjà à toi : fin
}

/** Ce qu'on possède déjà, par pièce ou catégorie d'accessoire. */
export type Owned = Partial<Record<Kind | Category, string>>

export type BrandWish = Partial<Record<Kind | Category | 'all', string[]>>
export interface ScreenWish {
  inches?: number
  oled?: boolean
  ultrawide?: boolean
  curved?: boolean
  // --- Écran précis (ajout).
  /** Fréquence choisie : un écran de cette fréquence, ou jusqu'au cran suivant (360 veut dire 360 et plus). */
  hz?: number
  /** Temps de réponse maximal, en millisecondes. */
  ms?: number
  panel?: Panel
  ratio?: Ratio
  priceMin?: number
  priceMax?: number
}

// --- Esthétique et écran précis (ajout).
export const STYLES = ['noir', 'blanc', 'rgb', 'sobre', 'gaming', 'premium'] as const
export type Style = (typeof STYLES)[number]
export const PANELS = ['ips', 'va', 'tn', 'oled', 'miniled'] as const
export type Panel = (typeof PANELS)[number]
export const RATIOS = ['16:9', '21:9', '32:9'] as const
export type Ratio = (typeof RATIOS)[number]
/** Crans de fréquence proposés, en Hz. */
export const HZ_STEPS = [60, 75, 100, 120, 144, 165, 180, 200, 240, 280, 360] as const

export const DEFAULT_PREFS: Prefs = {
  budget: 1600,
  gearBudget: 900,
  usage: 'jeux',
  resolution: '1440p',
  gpuBrand: 'indifferent',
  cpuBrand: 'indifferent',
  color: 'indifferent',
  rgb: 'indifferent',
  quiet: false,
  compact: false,
  wifi: false,
  cooling: 'indifferent',
  minRam: 16,
  minStorage: 1000,
  stores: [...STORES],
  brands: {},
  avoidBrands: [],
  gpuChip: '',
  screen: {},
  wireless: false,
  aesthetic: false,
  style: 'noir',
  owned: {},
}

export interface Line<K extends Kind = Kind> {
  part: PartOf<K>
  store: Store
  price: number
  basis: Basis
  /** Déjà à la personne : 0 €, hors liste d'achat. */
  owned?: boolean
}

export interface Build {
  parts: BuildParts
  lines: Line[]
  total: number
  /** Ce qu'il manque pour atteindre la config la moins chère, 0 si le budget suffit. */
  missing: number
  /** Indice interne de puissance pour l'usage choisi. */
  power: number
}

export const isKind = (value: string): value is Kind => (KINDS as readonly string[]).includes(value)
export const isStore = (value: string): value is Store => (STORES as readonly string[]).includes(value)
export const isCategory = (value: string): value is Category => (CATEGORIES as readonly string[]).includes(value)
