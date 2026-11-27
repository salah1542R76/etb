import { localizeFields, t, type Key, type Vars } from '../i18n'
import { findGear } from './gear'
import { CATEGORIES, KINDS, isCategory, isKind, type Board, type BoardSize, type BuildParts, type Case, type Category, type Cooler, type Cpu, type Gear, type GearShape, type Gpu, type Kind, type PartOf, type Prefs, type Psu, type Ram, type RamType, type Socket, type Ssd } from './model'
import { findPart, part, partsOf } from './parts'

/**
 * Mode « J'ai déjà des composants » : les pièces et accessoires que la personne possède.
 * Chacun est soit un modèle du catalogue, soit une pièce générique (identifiant en « x- ») décrite par
 * ce qui compte pour la compatibilité. Les valeurs des pièces génériques sont supposées, et le disent.
 */

export type OwnedKey = Kind | Category
export const OWNED_KEYS: readonly OwnedKey[] = [...KINDS, ...CATEGORIES]
export const isOwnedKey = (value: string): value is OwnedKey => isKind(value) || isCategory(value)
export const isGeneric = (id: string): boolean => id.startsWith('x-')

const common = (id: string, name: string, why: string) => ({ id, brand: '', name, look: 'neutre' as const, rgb: false, offers: {}, query: name, why })

/** Nom et explication en anglais pour une pièce générique : le français reste la valeur d'origine. */
const en = (name: Key, why: Key, vars: Vars = {}) => ({ name: t(name, vars, 'en'), why: t(why, vars, 'en') })

// --- Pièces génériques.

const SUPPOSED = 'Valeurs supposées : vérifie la fiche de ta pièce, ou choisis son modèle exact.'

/** Familles de processeurs : puissance reprise d'un modèle du catalogue de la même famille, sans refroidisseur ni puce graphique supposés. */
const CPU_FAMILIES: [string, string, string, Key][] = [
  ['x-cpu-am4', 'Processeur AM4 (Ryzen 3000 ou 5000)', 'cpu-5600', 'generic.cpuAm4'],
  ['x-cpu-am5', 'Processeur AM5 (Ryzen 7000 à 9000)', 'cpu-7600', 'generic.cpuAm5'],
  ['x-cpu-lga1700', 'Processeur Intel Core 12e à 14e génération', 'cpu-12400f', 'generic.cpuLga1700'],
  ['x-cpu-lga1851', 'Processeur Intel Core Ultra 200', 'cpu-245k', 'generic.cpuLga1851'],
]
const cpus: Cpu[] = CPU_FAMILIES.map(([id, name, ref, key]) => {
  const like = part(ref, 'cpu')
  return localizeFields({ ...like, ...common(id, name, `Puissance supposée proche d’un ${like.name}.`), igpu: false, boxedCooler: false }, en(key, 'generic.cpuWhy', { name: like.name }))
})

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-')

/** Une puce et sa mémoire suffisent : la plus longue carte connue de cette puce sert de longueur, pour ne rien laisser passer de trop juste. */
const gpus: Gpu[] = []
for (const g of partsOf('gpu')) {
  if (g.vendor === 'integre') continue
  const id = `x-gpu-${slug(g.chip)}-${g.vram}`
  const known = gpus.find((x) => x.id === id)
  if (known) {
    if (g.length > known.length) Object.assign(known, { length: g.length, fans: g.fans })
    continue
  }
  gpus.push(localizeFields({ ...g, ...common(id, `Carte graphique ${g.chip} ${g.vram} Go`, 'Longueur supposée : la plus longue connue pour cette puce.'), chip: g.chip }, en('generic.gpu', 'generic.gpuWhy', { chip: g.chip, vram: g.vram })))
}

const PLATFORMS: [Socket, RamType][] = [
  ['AM4', 'DDR4'],
  ['AM5', 'DDR5'],
  ['LGA1700', 'DDR4'],
  ['LGA1700', 'DDR5'],
  ['LGA1851', 'DDR5'],
]
const boards: Board[] = PLATFORMS.flatMap(([socket, ram]) =>
  (['ATX', 'mATX'] as BoardSize[]).map((size) =>
    localizeFields(
      {
        kind: 'board' as const,
        ...common(`x-board-${slug(socket)}-${slug(ram)}-${slug(size)}`, `Carte mère ${socket} ${ram} ${size === 'mATX' ? 'micro-ATX' : 'ATX'}`, SUPPOSED),
        socket,
        ram,
        size,
        wifi: false,
        tier: 2 as const,
      },
      en('generic.board', 'generic.supposed', { socket, ram, size: size === 'mATX' ? 'micro-ATX' : 'ATX' }),
    ),
  ),
)

const rams: Ram[] = (['DDR4', 'DDR5'] as RamType[]).flatMap((type) =>
  ([16, 32, 64] as const).map((gb) => localizeFields({ kind: 'ram' as const, ...common(`x-ram-${slug(type)}-${gb}`, `Mémoire ${gb} Go ${type}`, SUPPOSED), type, gb, mhz: type === 'DDR4' ? 3200 : 5600, sticks: 2 as const }, en('generic.ram', 'generic.supposed', { gb, type }))),
)

const ssds: Ssd[] = ([500, 1000, 2000, 4000] as const).map((gb) =>
  localizeFields({ kind: 'ssd' as const, ...common(`x-ssd-${gb}`, `SSD ${gb < 1000 ? `${gb} Go` : `${gb / 1000} To`}`, SUPPOSED), gb, gen: 3 as const }, en('generic.ssd', 'generic.supposed', { size: gb < 1000 ? t('unit.gb', { n: gb }, 'en') : t('unit.tb', { n: gb / 1000 }, 'en') })),
)

export const PSU_WATTS = [450, 500, 550, 600, 650, 700, 750, 850, 1000, 1200] as const
const psus: Psu[] = PSU_WATTS.map((watts) => localizeFields({ kind: 'psu' as const, ...common(`x-psu-${watts}`, `Alimentation ${watts} W`, 'Puissance lue sur l’étiquette de ton alimentation.'), watts, tier: 1 as const, modular: false }, en('generic.psu', 'generic.psuWhy', { watts })))

const cases: Case[] = [
  { kind: 'case', ...common('x-case-atx', 'Boîtier ATX moyen tour', 'Valeurs supposées : carte graphique jusqu’à 320 mm, ventirad 160 mm, radiateur 240 mm. Vérifie la fiche de ton boîtier.'), fits: ['ATX', 'mATX'], gpuMax: 320, coolerMax: 160, radMax: 240, fans: 0, style: 'vitre' },
  { kind: 'case', ...common('x-case-matx', 'Boîtier micro-ATX', 'Valeurs supposées : carte graphique jusqu’à 300 mm, ventirad 155 mm, radiateur 240 mm. Vérifie la fiche de ton boîtier.'), fits: ['mATX'], gpuMax: 300, coolerMax: 155, radMax: 240, fans: 0, style: 'vitre' },
]

const coolers: Cooler[] = [
  localizeFields<Cooler>({ kind: 'cooler', ...common('x-cooler-air', 'Ventirad simple tour', SUPPOSED), type: 'air', height: 155, rad: 0, tdp: 150, quiet: 1 }, en('generic.air', 'generic.supposed')),
  localizeFields<Cooler>({ kind: 'cooler', ...common('x-cooler-air2', 'Ventirad double tour', SUPPOSED), type: 'air', height: 160, rad: 0, tdp: 220, quiet: 2, dual: true }, en('generic.air2', 'generic.supposed')),
  // Capacités reprises des watercoolings les moins chers du catalogue, à taille de radiateur égale.
  ...([240, 280, 360] as const).map((rad): Cooler => localizeFields<Cooler>({ kind: 'cooler', ...common(`x-cooler-aio-${rad}`, `Watercooling ${rad} mm`, SUPPOSED), type: 'aio', height: 60, rad, tdp: { 240: 220, 280: 260, 360: 290 }[rad], quiet: 1 }, en('generic.aio', 'generic.supposed', { rad }))),
]

localizeFields(cases[0]!, en('generic.caseAtx', 'generic.caseAtxWhy'))
localizeFields(cases[1]!, en('generic.caseMatx', 'generic.caseMatxWhy'))

const GENERIC_PARTS = new Map<string, PartOf<Kind>>([...cpus, ...gpus, ...boards, ...rams, ...ssds, ...psus, ...cases, ...coolers].map((p) => [p.id, p]))

// --- Accessoires génériques : seul l'écran a des variantes, la scène 3D a besoin de sa taille.

const gearItem = (category: Category, id: string, name: string, shape: GearShape, facts: string[], english: { name: string; facts: string[] }): Gear =>
  localizeFields<Gear>({ ...common(id, name, 'Déjà à toi.'), category, rank: 0, facts, shape }, { ...english, why: t('generic.mine', {}, 'en') })
const screen = (inches: number, res: string) => ({ name: t('generic.screen', { inches, res }, 'en'), facts: [t('unit.inches', { n: inches }, 'en'), res] })
const GENERIC_GEAR = new Map<string, Gear>(
  [
    gearItem('ecran', 'x-ecran-24', 'Écran 24 pouces 1080p', { inches: 24, res: '1080p' }, ['24 pouces', '1080p'], screen(24, '1080p')),
    gearItem('ecran', 'x-ecran-27', 'Écran 27 pouces 1440p', { inches: 27, res: '1440p' }, ['27 pouces', '1440p'], screen(27, '1440p')),
    gearItem('ecran', 'x-ecran-27-4k', 'Écran 27 pouces 4K', { inches: 27, res: '4k' }, ['27 pouces', '4K'], screen(27, '4K')),
    gearItem('ecran', 'x-ecran-32-4k', 'Écran 32 pouces 4K', { inches: 32, res: '4k' }, ['32 pouces', '4K'], screen(32, '4K')),
    gearItem('ecran', 'x-ecran-34-uw', 'Écran 34 pouces ultra-large', { inches: 34, res: '1440p', ultrawide: true }, ['34 pouces', 'ultra-large'], { name: t('generic.screenUw', {}, 'en'), facts: [t('unit.inches', { n: 34 }, 'en'), 'ultrawide'] }),
    ...CATEGORIES.filter((c) => c !== 'ecran').map((c) => gearItem(c, `x-${c}`, 'Ton modèle', {}, [], { name: t('owned.yourModelName', {}, 'en'), facts: [] })),
  ].map((g) => [g.id, g]),
)

/** Choix génériques proposés pour une pièce ou un accessoire. */
export function genericOptions(key: OwnedKey): { id: string; label: string }[] {
  const list = isKind(key) ? [...GENERIC_PARTS.values()].filter((p) => p.kind === key) : [...GENERIC_GEAR.values()].filter((g) => g.category === key)
  return list.map((x) => ({ id: x.id, label: x.name }))
}

/** Ce qu'on suppose tant que la personne n'a rien précisé. */
export const OWNED_DEFAULT: Record<OwnedKey, string> = {
  cpu: 'x-cpu-am5',
  cooler: 'x-cooler-air',
  board: 'x-board-am5-ddr5-atx',
  ram: 'x-ram-ddr5-16',
  gpu: 'x-gpu-rtx-3060-12',
  ssd: 'x-ssd-1000',
  psu: 'x-psu-650',
  case: 'x-case-atx',
  ...(Object.fromEntries(CATEGORIES.map((c) => [c, c === 'ecran' ? 'x-ecran-27' : `x-${c}`])) as Record<Category, string>),
}

export function ownedPart<K extends Kind>(kind: K, id: string): PartOf<K> | undefined {
  const p = findPart(id) ?? GENERIC_PARTS.get(id)
  return p?.kind === kind ? (p as PartOf<K>) : undefined
}

export function ownedGear(category: Category, id: string): Gear | undefined {
  const g = findGear(id) ?? GENERIC_GEAR.get(id)
  return g?.category === category ? g : undefined
}

export const validOwned = (key: string, id: string): boolean => (isKind(key) ? !!ownedPart(key, id) : isCategory(key) && !!ownedGear(key, id))

const partsCache = new WeakMap<object, Partial<BuildParts>>()
const NONE: Partial<BuildParts> = {}

/** Les pièces du PC déjà à la personne. Appelé dans les boucles du composeur : gardé en cache par réglages. */
export function ownedParts(prefs: Pick<Prefs, 'owned'>): Partial<BuildParts> {
  const owned = prefs.owned
  if (!owned) return NONE
  const known = partsCache.get(owned)
  if (known) return known
  const out: Partial<BuildParts> = {}
  for (const kind of KINDS) {
    const p = owned[kind] ? ownedPart(kind, owned[kind]) : undefined
    if (p) Object.assign(out, { [kind]: p })
  }
  partsCache.set(owned, out)
  return out
}

export function ownedGearOf(prefs: Pick<Prefs, 'owned'>): Partial<Record<Category, Gear>> {
  const out: Partial<Record<Category, Gear>> = {}
  for (const c of CATEGORIES) {
    const g = prefs.owned?.[c] ? ownedGear(c, prefs.owned[c]) : undefined
    if (g) out[c] = g
  }
  return out
}

// --- Lire une description libre : « alimentation 650 W », « RTX 3060 12 Go », « boîtier micro-ATX ».

const plain = (text: string) =>
  ` ${text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')} `

const number = (t: string, unit: string) => [...t.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?) ?${unit}\\b`, 'g'))].map((m) => Number(m[1]!.replace(',', '.')))

/** Plus grande valeur de la liste qui ne dépasse pas `n` : en cas de doute, on suppose moins, jamais plus. */
const atMost = <T extends number>(list: readonly T[], n: number): T | undefined => [...list].reverse().find((x) => x <= n) ?? (n > 0 ? list[0] : undefined)

const SOCKET_HINTS: [RegExp, Socket][] = [
  [/ am4 | (a320|a520|b350|b450|b550|x370|x470|x570)m? | ryzen [3579] [345][0-9]{3}/, 'AM4'],
  [/ am5 | (a620|b650e?|x670e?|b840|b850|x870e?)m? | ryzen [3579] [789][0-9]{3}/, 'AM5'],
  [/ (lga ?)?1851 | (h810|b860|z890)m? | ultra /, 'LGA1851'],
  [/ (lga ?)?1700 | (h610|b660|h670|z690|b760|h770|z790)m? | i[3579] 1[234][0-9]{3}| 1[234]e /, 'LGA1700'],
]

/** La pièce générique qui correspond le mieux à une description, ou rien si elle ne dit pas assez. */
export function readGeneric(key: OwnedKey, text: string): string | undefined {
  // shortcut: quelques mots anglais suffisent (inch, tower, liquid, water) ; le reste est commun aux deux langues.
  const t = plain(text)
  const matx = / (m ?atx|micro|matx|mini)/.test(t)
  switch (key) {
    case 'psu': {
      const w = number(t, 'w')[0] ?? number(t, 'watts?')[0]
      return w ? `x-psu-${atMost(PSU_WATTS, w)}` : undefined
    }
    case 'gpu': {
      const vram = number(t, 'go')[0] ?? number(t, 'gb')[0]
      // Le nom le plus long d'abord : « RTX 5060 Ti » avant « RTX 5060 ».
      const chips = [...new Set(gpus.map((g) => g.chip))].sort((a, b) => b.length - a.length)
      const chip = chips.find((c) => t.includes(plain(c)) || t.replace(/ /g, '').includes(plain(c).replace(/ /g, '')))
      if (!chip) return undefined
      const same = gpus.filter((g) => g.chip === chip)
      return (same.find((g) => g.vram === vram) ?? same[0])!.id
    }
    case 'case':
      return matx ? 'x-case-matx' : / (atx|boitier|tour|tower|case) /.test(t) ? 'x-case-atx' : undefined
    case 'board': {
      const socket = SOCKET_HINTS.find(([re]) => re.test(t))?.[1]
      if (!socket) return undefined
      const ram: RamType = / ddr4 | d4 /.test(t) ? 'DDR4' : / ddr5 | d5 /.test(t) ? 'DDR5' : socket === 'AM4' ? 'DDR4' : 'DDR5'
      const pair = PLATFORMS.find(([s, r]) => s === socket && r === ram) ?? PLATFORMS.find(([s]) => s === socket)!
      return `x-board-${slug(pair[0])}-${slug(pair[1])}-${matx ? 'matx' : 'atx'}`
    }
    case 'cpu': {
      const socket = SOCKET_HINTS.find(([re]) => re.test(t))?.[1]
      return socket ? `x-cpu-${slug(socket)}` : undefined
    }
    case 'ram': {
      const type = / ddr4 /.test(t) ? 'ddr4' : / ddr5 /.test(t) ? 'ddr5' : undefined
      const gb = atMost([16, 32, 64] as const, number(t, 'go')[0] ?? number(t, 'gb')[0] ?? 0)
      return type && gb ? `x-ram-${type}-${gb}` : undefined
    }
    case 'ssd': {
      const gb = number(t, 'to').map((n) => n * 1000)[0] ?? number(t, 'tb').map((n) => n * 1000)[0] ?? number(t, 'go')[0] ?? number(t, 'gb')[0]
      return gb ? `x-ssd-${atMost([500, 1000, 2000, 4000] as const, gb)}` : undefined
    }
    case 'cooler': {
      const rad = [360, 280, 240].find((r) => t.includes(` ${r} `))
      if (rad || / (aio|watercooling|watercool|liquide|liquid|eau|water) /.test(t)) return `x-cooler-aio-${rad ?? 240}`
      if (/ (double|dual|deux tours|two towers) /.test(t)) return 'x-cooler-air2'
      return / (ventirad|air|ventilateur|tour|tower|fan) /.test(t) ? 'x-cooler-air' : undefined
    }
    case 'ecran': {
      const inches = number(t, '(pouces?|po|inch(?:es)?|in|")')[0] ?? Number(/ (2[4-9]|3[0-9]) /.exec(t)?.[1] ?? 0)
      if (/ (ultra ?wide|ultra large|21 9) /.test(t) || inches >= 34) return 'x-ecran-34-uw'
      const fourK = / (4k|2160p|uhd) /.test(t)
      if (inches >= 30) return 'x-ecran-32-4k'
      if (fourK) return 'x-ecran-27-4k'
      if (inches >= 26 || / (1440p|2k|qhd) /.test(t)) return 'x-ecran-27'
      return inches ? 'x-ecran-24' : undefined
    }
    default:
      return `x-${key}`
  }
}
