import { bilingual, lang, locale, num, t, type Lang } from '../i18n'
import { SECTION_EN } from '../i18n/content-en'
import { isCategory, isKind, type Category, type Kind, type Prefs } from './model'

/**
 * Tout ce qui touche aux crédits et qui doit être pareil dans le navigateur et sur le serveur :
 * les paquets, les prix, les sections qu'on débloque et ce que l'aperçu laisse voir.
 * Pour changer un tarif, c'est ici et nulle part ailleurs.
 */

/** Ce qu'on débloque : le PC, les périphériques (écran, clavier…), le confort (bureau, chaise…). */
export const SECTIONS = ['pc', 'peripheriques', 'confort'] as const
export type Section = (typeof SECTIONS)[number]

export const SECTION_LABEL: Record<Section, string> = bilingual(
  {
    pc: 'Le PC',
    peripheriques: 'Écran et périphériques',
    confort: 'Bureau et confort',
  },
  SECTION_EN,
)

/** Prix à l'unité. Leur somme (1200) dépasse volontairement le setup complet (1000). */
export const SECTION_PRICE: Record<Section, number> = { pc: 500, peripheriques: 400, confort: 300 }

/** Un setup complet : le PC, les périphériques et le confort. */
export const FULL_SETUP = 1000

export const SECTION_OF: Record<Category, Exclude<Section, 'pc'>> = {
  ecran: 'peripheriques',
  clavier: 'peripheriques',
  souris: 'peripheriques',
  tapis: 'peripheriques',
  casque: 'peripheriques',
  micro: 'peripheriques',
  webcam: 'peripheriques',
  enceintes: 'peripheriques',
  bureau: 'confort',
  chaise: 'confort',
  bras: 'confort',
  lampe: 'confort',
}

/**
 * Prix de ces sections prises ensemble. Une seule : son prix. Deux ou plus : cinq sixièmes de la somme,
 * arrondis au-dessus à 50 crédits, ce qui fait tomber les trois sections sur exactement 1000.
 */
export function price(sections: readonly Section[]): number {
  const unique = [...new Set(sections)]
  const sum = unique.reduce((n, s) => n + SECTION_PRICE[s], 0)
  return unique.length < 2 ? sum : Math.ceil(sum / 60) * 50
}

export interface Pack {
  id: string
  credits: number
  /** Prix en centimes d'euro. */
  cents: number
}

export const PACKS: readonly Pack[] = [
  { id: 'c1000', credits: 1000, cents: 299 },
  { id: 'c2000', credits: 2000, cents: 500 },
  { id: 'c5000', credits: 5000, cents: 700 },
  { id: 'c10000', credits: 10000, cents: 1000 },
]

export const packOf = (id: unknown): Pack | undefined => PACKS.find((p) => p.id === id)

const centsFormat = (fraction: number, l: Lang) => new Intl.NumberFormat(locale(l), { style: 'currency', currency: 'EUR', minimumFractionDigits: fraction, maximumFractionDigits: fraction })

/** 299 donne « 2,99 € », 500 donne « 5 € ». */
export const euroCents = (cents: number, l: Lang = lang()): string => centsFormat(cents % 100 === 0 ? 0 : 2, l).format(cents / 100)

/** « 1 000 crédits », « 1,000 credits » ; le serveur passe la langue de la requête. */
export const creditsText = (n: number, l: Lang = lang()): string => t('credits.count', { n: Math.abs(n), count: num(Math.round(n), l) }, l)

/** Ce que l'aperçu laisse voir, par section, quand elle est verrouillée. */
export const SAMPLE: Record<Section, readonly (Kind | Category)[]> = {
  pc: ['gpu', 'cpu'],
  peripheriques: ['ecran'],
  confort: ['chaise'],
}

/**
 * Les lignes d'une section qu'on a le droit de voir. Débloquée : toutes. Verrouillée : l'échantillon prévu,
 * rien d'autre. Sans lui (catégorie décochée), rien ne se voit : une « première ligne » de remplacement
 * laisserait tout découvrir en décochant les catégories une à une.
 */
export function revealed(section: Section, unlocked: boolean, present: readonly string[]): Set<string> {
  if (unlocked) return new Set(present)
  return new Set(present.filter((id) => (SAMPLE[section] as readonly string[]).includes(id)))
}

/** Hachage court (cyrb53) : sert à reconnaître une config, jamais à protéger quoi que ce soit. */
function hash(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36).padStart(10, '0')
}

/** Version du calcul de l'empreinte : la changer verrouille de nouveau toutes les configs déjà payées. À ne jamais faire à la légère. */
const PRINT_VERSION = 'v1'

/** Réglages qui décident du PC, listés un par un : ajouter un champ à `Prefs` ne doit pas changer les empreintes déjà payées. */
export const PC_FIELDS = ['budget', 'usage', 'resolution', 'gpuBrand', 'cpuBrand', 'color', 'rgb', 'quiet', 'compact', 'wifi', 'minRam', 'minStorage', 'stores'] as const satisfies readonly (keyof Prefs)[]

/** Réglages qui décident d'une section du setup. */
export const GEAR_FIELDS = ['gearBudget', 'stores', 'color', 'rgb', 'usage', 'resolution'] as const satisfies readonly (keyof Prefs)[]

/**
 * Empreinte des réglages qui décident d'une section. Le PC dépend de tout sauf du budget du setup,
 * le setup de son budget, de la couleur, des lumières, de l'usage, de la netteté et des magasins.
 * Les pièces choisies à la main n'y sont pas : changer une pièce d'une config débloquée reste gratuit.
 */
export function fingerprint(prefs: Prefs, section: Section): string {
  const fields = section === 'pc' ? PC_FIELDS : GEAR_FIELDS
  const values: unknown[] = fields.map((k) => (k === 'stores' ? [...prefs.stores].sort() : prefs[k]))
  const late = lateValues(prefs, section)
  if (late) values.push(late)
  // --- Déjà à toi : ajouté seulement s'il y en a, pour que les empreintes déjà payées ne bougent pas.
  const mine = Object.entries(prefs.owned ?? {})
    // Chaque objet ne compte que dans sa section : une chaise à toi ne relocke pas les périphériques.
    .filter(([k, id]) => id && (section === 'pc' ? isKind(k) : isCategory(k) && SECTION_OF[k] === section))
    .sort(([a], [b]) => (a < b ? -1 : 1))
  if (mine.length) values.push(mine)
  return hash(JSON.stringify([PRINT_VERSION, ...values]))
}

// --- Réglages ajoutés après coup (esthétique, écran précis).
/** Clés de l'écran voulu qui décident du choix, dans un ordre fixe. */
const SCREEN_KEYS = ['inches', 'oled', 'ultrawide', 'curved', 'hz', 'ms', 'panel', 'ratio', 'priceMin', 'priceMax'] as const

/**
 * Comptés seulement quand ils quittent leur valeur par défaut : une config d'avant garde exactement son empreinte,
 * donc ce que les clients ont déjà payé reste débloqué. L'écran ne décide que des périphériques.
 */
function lateValues(prefs: Prefs, section: Section): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {}
  if (prefs.aesthetic) out.style = prefs.style
  if (section === 'peripheriques') {
    const screen = Object.fromEntries(SCREEN_KEYS.flatMap((k) => (prefs.screen?.[k] ? [[k, prefs.screen[k]]] : [])))
    if (Object.keys(screen).length) out.screen = screen
  }
  return Object.keys(out).length ? out : undefined
}

/** Clé d'un déblocage : la section et l'empreinte de la config qu'on a payée. */
export const keyOf = (section: Section, print: string): string => `${section}:${print}`

// --- Montage en 3D (début) ---
/** Prix d'un lancement du montage en 3D. Il inclut le détail du PC de la config montée (sa clé `pc`), sans supplément. */
export const ASSEMBLY_PRICE = 600
// --- Montage en 3D (fin) ---
