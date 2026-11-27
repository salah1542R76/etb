import { t, type Key } from '../i18n'
import { splitTotal } from './budget'
import { bestOffer, swap } from './composer'
import { GAMES } from './games'
import { GEAR, gearOf } from './gear'
import { splitBudget, type GearBuild } from './gearpicker'
import { GEAR_LESSONS, LESSONS } from './lessons'
import { DEFAULT_PREFS, STORES, isKind, type BrandWish, type Build, type Category, type Cpu, type Gear, type Gpu, type Item, type Kind, type PartOf, type Prefs, type ScreenWish, type Store } from './model'
import { PARTS, findPart, partsOf } from './parts'
import { DEFAULT_CATEGORIES } from './share'
import { STORE_INFO } from './stores'

export interface Wishes {
  prefs: Partial<Prefs>
  /** Plafond demandé pour un accessoire précis. */
  caps: Partial<Record<Category, number>>
  /** Ce qui a été compris, à montrer à la personne. */
  understood: string[]
  /** Reconnu mais impossible à suivre : marque absente du catalogue, couleur qu'on ne vend pas… */
  missed: string[]
  /** Pièces précises demandées (un processeur nommé). */
  parts: string[]
  /** Premier jeu cité qu'on sait estimer, pour montrer ses images par seconde. */
  game?: string
  /** Accessoires précis à mettre : clavier mécanique, écran gardé… */
  gear: string[]
  /** Accessoires à ajouter au setup ou à en retirer. */
  add: Category[]
  drop: Category[]
  /** « Remets par défaut » : tout repart de zéro avant le reste de la demande. */
  reset: boolean
}

/** Ce qui est déjà choisi : « plus de mémoire » ou « moins cher » partent de là. */
export interface Now {
  prefs: Prefs
  build?: Build
  gear?: GearBuild
  categories?: Category[]
  /** Pièces et accessoires que la personne voit : on ne s'appuie pas sur un article masqué pour lui répondre, et on n'en pose pas. */
  seen?: (slot: Slot) => boolean
}

export type Slot = Kind | Category

/** Fautes de frappe et argot courants, ramenés au mot que la suite comprend. */
const FIXES: [RegExp, string][] = [
  [/\b(?:blan|blnc|blanck|blance|whit)\b/g, 'blanc'],
  [/\b(?:memoir|memoires|memore|memwar|memmoire)\b/g, 'memoire'],
  [/\bbarr?ett?es?\b/g, 'barrettes'],
  [/\bsto(?:k|c|ck)age\b/g, 'stockage'],
  [/\b(?:proco|procceseur|proceseur|prosesseur|processor|processur|procceceur|processeurs)\b/g, 'processeur'],
  [/\bcartes? (?:gra(?:ph|f)(?:i(?:que|k|c|q)?)?s?|video)\b/g, 'carte graphique'],
  [/\b(?:gamr|gameur|gammer|gamerz)\b/g, 'gamer'],
  [/\b(?:fornite|fortnit|fortnight|fortine|fornit)\b/g, 'fortnite'],
  [/\b(?:nvidea|nvdia|nvida|nividia|nvidiaa)\b/g, 'nvidia'],
  [/\bge ?forces?\b/g, 'geforce'],
  [/\b(?:counter[- ]?strike(?: ?2| go)?|cs ?go|cs ?2)\b/g, 'cs2'],
  [/\bvalo\b/g, 'valorant'],
  // Sinon « 2077 » passe pour un budget.
  [/\bcyber ?punk(?: 2077)?\b/g, 'cyberpunk'],
  [/\b(?:wi[ -]?f[iy]+|wiffi)\b/g, 'wifi'],
  [/\b(?:rizen|ryzn|raizen|ryzem)\b/g, 'ryzen'],
  [/\b(?:occaz|occase|ocaz|ocasion)\b/g, 'occasion'],
  [/\bsilensi/g, 'silenci'],
  [/\b(?:boiter|boitie)\b/g, 'boitier'],
  [/\bcarte[- ]?meres?\b|\bmobo\b|\bmotherboard\b/g, 'carte mere'],
  // « 1k5 » : 1 500 €.
  [/\b(\d{1,2})k(\d)\b/g, '$1,$2k'],
]

/**
 * Couche anglaise : les tournures anglaises courantes ramenées aux mots français que la suite comprend.
 * shortcut: une liste de synonymes, pas une grammaire ; le français reste la langue de référence du lecteur. À enrichir d'après les demandes réelles.
 */
const ENGLISH: [RegExp, string][] = [
  // Montants : « €1,200 », « 1,200 euros », « 50 bucks ».
  [/\b(\d{1,2}),(\d{3})(?!\d)/g, '$1$2'],
  [/€\s*(\d+(?:[.,]\d+)?)(\s*k\b)?/g, '$1$2 €'],
  [/\bbucks?\b/g, 'balles'],
  // Négations et liaisons.
  [/\bwithout (?:raising|increasing|going over) (?:the |my )?budget\b/g, 'sans augmenter le budget'],
  [/\b(?:not|no) more expensive\b/g, 'pas plus cher'],
  [/\bwithout\b/g, 'sans'],
  [/\bno need for\b/g, 'pas besoin de'],
  [/\bno\b/g, 'pas de'],
  [/\bnot\b/g, 'pas'],
  [/\bexcept\b/g, 'sauf'],
  [/\bavoid\w*/g, 'evite'],
  [/\bnever\b/g, 'jamais'],
  [/\b(?:remove|drop|delete)\b/g, 'retire'],
  [/\bbetween\b/g, 'entre'],
  [/\band\b/g, 'et'],
  [/\bwith\b/g, 'avec'],
  [/\bbut\b/g, 'mais'],
  [/\bthen\b/g, 'puis'],
  [/\bthe\b ?/g, ''],
  [/\bmore than\b/g, 'plus de'],
  // Budget.
  [/\b(?:cheaper|less expensive|lower (?:my |the )?budget|reduce (?:my |the )?budget)\b/g, 'moins cher'],
  [/\btoo expensive\b/g, 'trop cher'],
  [/\b(?:raise|increase) (?:my |the )?budget\b|\bmore budget\b|\bbigger budget\b/g, 'monte le budget'],
  [/\bmore expensive\b/g, 'plus cher'],
  [/\bsame (?:budget|price)\b/g, 'meme budget'],
  [/\b(?:all[- ]in|all included|everything included|in total)\b/g, 'tout compris'],
  // Plus ou moins de quelque chose.
  [/\b(?:more powerful|stronger|faster|beefier)\b/g, 'plus puissant'],
  [/\bbetter\b/g, 'meilleur'],
  [/\bhigh[- ]end\b/g, 'haut de gamme'],
  [/\bmore (?:fps|frames|performance)\b/g, 'plus de fps'],
  [/\bmore (?:ram|memory)\b/g, 'plus de memoire'],
  [/\bless (?:ram|memory)\b/g, 'moins de memoire'],
  [/\bmore (?:storage|space)\b/g, 'plus de stockage'],
  [/\bless storage\b/g, 'moins de stockage'],
  [/\b(?:bigger|larger) (?:screen|monitor|display)\b/g, 'plus grand ecran'],
  [/\bsmaller (?:screen|monitor|display)\b/g, 'plus petit ecran'],
  // Pièces et accessoires.
  [/\b(?:graphics?|video) cards?\b/g, 'carte graphique'],
  [/\bcards?\b/g, 'carte'],
  [/\bmemory\b/g, 'memoire'],
  [/\bstorage\b/g, 'stockage'],
  [/\b(?:hard )?(?:drive|disk)s?\b/g, 'disque'],
  [/\bpower supply\b/g, 'alimentation'],
  [/\b(?:liquid|water)[- ]?cool(?:ing|er|ed)?\b/g, 'watercooling'],
  [/\bair[- ]?cool(?:ing|er|ed)?\b/g, 'ventirad'],
  [/\bcooling\b/g, 'refroidissement'],
  [/\bfans?\b/g, 'ventilateur'],
  [/\btower\b/g, 'tour'],
  [/\b(?:monitor|screen) arm\b/g, 'bras'],
  [/\b(?:monitor|screen|display)s?\b/g, 'ecran'],
  [/\bkeyboards?\b/g, 'clavier'],
  [/\bmouse ?(?:pad|mat)s?\b/g, 'tapis'],
  [/\b(?:mouse|mice)\b/g, 'souris'],
  [/\b(?:headsets?|headphones)\b/g, 'casque'],
  [/\bmic(?:rophone)?s?\b/g, 'micro'],
  [/\bspeakers?\b/g, 'enceinte'],
  [/\bdesks?\b/g, 'bureau'],
  [/\bchairs?\b/g, 'chaise'],
  [/\blamps?\b/g, 'lampe'],
  [/\bcamera\b/g, 'webcam'],
  [/\bperipherals?\b/g, 'peripheriques'],
  [/\baccessor(?:y|ies)\b/g, 'accessoires'],
  [/\badd (?:an? )/g, 'ajoute un '],
  [/\badd\b/g, 'ajoute'],
  [/\b(?:keep|leave)\b/g, 'garde'],
  [/\b(?:another|other|different) brand(?: of| for)?\b/g, 'autre marque de'],
  [/\b(?:any brand|brand doesn'?t matter)\b/g, 'peu importe la marque'],
  [/\b(?:change (?:the )?colou?r|other colou?r|different colou?r)\b/g, 'change de couleur'],
  // Goûts et usages.
  [/\b(?:quiet(?:er)?|silent|silence|less noise|low noise|noiseless)\b/g, 'silencieux'],
  [/\b(?:small form factor|sff|small case|smaller pc)\b/g, 'compact'],
  [/\b(?:bigger case|full tower)\b/g, 'grand boitier'],
  [/\blighting\b|\blights\b/g, 'lumieres'],
  [/\bmechanical\b/g, 'mecanique'],
  [/\b(?:for my back|back pain)\b/g, 'mal au dos'],
  [/\bplay(?:ing)?\b/g, 'jouer'],
  [/\b(?:video )?editing\b/g, 'montage'],
  [/\brendering\b/g, 'rendu'],
  [/\b(?:office work|office|homework|school|studies|study)\b/g, 'bureautique'],
  [/(?<!')\bai\b/g, 'ia'],
  [/\b(?:used|second[- ]hand|refurbished)\b/g, 'occasion'],
  [/\b(?:only new|new only)\b/g, 'neuf uniquement'],
  [/\b(?:all three|all stores|everywhere)\b/g, 'les trois'],
  [/\b(?:start over|start again|reset everything|(?:back|reset) to defaults?)\b/g, 'remets tout par defaut'],
  [/\bred\b(?! dead)/g, 'rouge'],
  [/\bblue\b/g, 'bleu'],
  [/\bgreen\b/g, 'vert'],
  [/\bpurple\b/g, 'violet'],
  [/\byellow\b/g, 'jaune'],
  [/\bgr[ae]y\b/g, 'gris'],
  [/\bsilver\b(?! ?stone)/g, 'argente'],
  [/\bgold(?:en)?\b/g, 'dore'],
]

const clean = (text: string) =>
  [...ENGLISH, ...FIXES].reduce(
    (s, [from, to]) => s.replace(from, to),
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[’‘`]/g, "'"),
  )

/** Ce qui précède un mot refusé : « sans », « pas de », « sauf », « évite »… */
const NO = String.raw`(?:\bsans|\bpas(?: de| d'| du| des| besoin(?: de| du| d')?)?|\baucune?|\bni|\bsauf|\bhors|\bautre que|\bevit\w*|\bjamais|\bsurtout pas(?: de| d')?|\bmoins d(?:e |')|\benlev\w*|\bretir\w*|\bsupprim\w*|\bvire[rz]?\b|\bne (?:\w+ )?plus(?: de| d')?)\s*`
const ARTICLE = String.raw`(?:les? |la |l'|des |du |de |d')?`

const GEAR_WORDS: [Category, string][] = [
  ['souris', 'souris'],
  ['clavier', 'clavier'],
  ['casque', 'casque'],
  ['micro', 'micro(?:phone)?'],
  ['webcam', 'webcam'],
  ['enceintes', 'enceinte'],
  ['chaise', 'chaise|fauteuil'],
  ['tapis', 'tapis'],
  ['bras', 'bras'],
  ['lampe', 'lampe'],
  ['ecran', 'ecran|moniteur'],
  ['bureau', 'bureau'],
]

/** Mots qui désignent une pièce : une marque dite à côté vise cette pièce. */
const SLOT_WORDS: [Slot, string][] = [
  ['board', String.raw`carte mere|\bcm\b`],
  ['case', String.raw`boitier|chassis|\bcase\b`],
  ['psu', String.raw`\balim\w*|\bpsu\b`],
  ['cooler', String.raw`ventirad|refroidi\w*|water ?cool\w*|\baio\b|radiateur|\bcooler\b|ventilo\w*|ventilateur`],
  ['ram', String.raw`\bram\b|memoire|barrettes?|\bddr\d`],
  ['ssd', String.raw`\bssd\b|disque|stockage|nvme|\bm\.?2\b`],
  ['gpu', String.raw`cartes? graphiques?|\bcg\b|\bgpu\b|\brtx\b|\bgtx\b|\brx\b|radeon|geforce`],
  ['cpu', String.raw`processeur|\bcpu\b|\bproc\b`],
  ...GEAR_WORDS.map(([c, w]): [Slot, string] => [c, String.raw`\b(?:${w})s?\b`]),
]

export const slotLabel = (slot: Slot) => ((LESSONS as Record<string, { title: string }>)[slot] ?? GEAR_LESSONS[slot as Category]).title.toLowerCase()

// --- Marques : celles du catalogue sont lues dans le catalogue, pour ne jamais promettre ce qu'on ne vend pas.

const NOT_BRANDS = new Set(['Fourni', 'Générique', 'Intégrée', 'AMD', 'Intel'])
/** Ce que chaque marque vend chez nous, pièce par pièce. */
const CARRIES = new Map<string, Set<Slot>>()
for (const x of [...PARTS, ...GEAR]) {
  if (NOT_BRANDS.has(x.brand)) continue
  const slots = CARRIES.get(x.brand) ?? new Set<Slot>()
  slots.add('category' in x ? x.category : x.kind)
  CARRIES.set(x.brand, slots)
}

/** Autres façons d'écrire une marque : gammes, fautes courantes. */
const ALIASES: Record<string, string> = {
  MSI: 'msi|mag|mpg|meg',
  Asus: 'asus|rog|tuf|strix|astral',
  Gigabyte: 'gigabyte|gigabite|aorus',
  ASRock: 'asrock|as rock',
  Corsair: 'corsair|corsaire',
  'Lian Li': 'lian ?li',
  'Fractal Design': 'fractal(?: design)?',
  'be quiet!': 'be ?quiet',
  Arctic: 'arctic|artic',
  Thermalright: 'thermal ?right',
  Kingston: 'kingston|fury',
  'G.Skill': String.raw`g\.? ?skill|trident`,
  Samsung: 'samsung|odyssey',
  WD: 'wd|western digital',
  'Cooler Master': 'cooler ?master',
  Sapphire: 'sapphire|saphire',
  PowerColor: 'power ?color',
  Inno3D: 'inno ?3d',
  Logitech: 'logitech|logitec|logi',
  Razer: 'razer|razor',
  SteelSeries: 'steel ?series',
  HyperX: 'hyper ?x',
  'The G-Lab': 'g-? ?lab',
  Noblechairs: 'noble ?chairs?',
  Flexispot: 'flexi ?spot',
}

const nameRegex = (brand: string) =>
  clean(brand)
    .replace(/[^a-z0-9 -]/g, ' ')
    .trim()
    .replace(/[ -]+/g, '[- ]?')

const BRANDS = [...CARRIES.keys()].map((brand) => ({ brand, re: new RegExp(String.raw`\b(?:${ALIASES[brand] ? `${ALIASES[brand]}|` : ''}${nameRegex(brand)})\b`, 'g') }))

/** Marques connues qu'on ne vend pas : on le dit au lieu de se taire. */
const ABSENT: [string, string][] = [
  ['Crucial', 'crucial'],
  ['Seagate', 'seagate'],
  ['Phanteks', 'phanteks?'],
  ['DeepCool', 'deep ?cool'],
  ['Montech', 'montech'],
  ['Thermaltake', 'thermaltake'],
  ['EVGA', 'evga'],
  ['Antec', 'antec'],
  ['SilverStone', 'silver ?stone'],
  ['Seasonic', 'sea ?sonic'],
  ['Sharkoon', 'sharkoon'],
  ['Kolink', 'kolink'],
  ['Endorfy', 'endorfy'],
  ['Patriot', 'patriot'],
  ['TeamGroup', 'team ?group|t-?force'],
  ['Biostar', 'biostar'],
  ['Hyte', 'hyte'],
  ['Cougar', 'cougar'],
  ['Mars Gaming', 'mars gaming'],
  ['Acer', 'acer|predator'],
  ['Alienware', 'alienware'],
  ['Dell', 'dell'],
  ['ViewSonic', 'view ?sonic'],
  ['iiyama', 'iiyama'],
  ['Philips', 'philips'],
  ['HP', 'hp'],
  ['Lenovo', 'lenovo'],
  ['Keychron', 'keychron'],
  ['Ducky', 'ducky'],
  ['Glorious', 'glorious'],
  ['Roccat', 'roccat'],
  ['Turtle Beach', 'turtle ?beach'],
  ['Sennheiser', 'sennheiser'],
  ['Beyerdynamic', 'beyer ?dynamic'],
  ['Zowie', 'zowie'],
  ['Secretlab', 'secret ?lab'],
]

// --- Modèles précis, lus dans le catalogue.

type GpuVendor = 'nvidia' | 'amd' | 'intel'
const GPU_CHIPS = new Map<string, { chip: string; vendor: GpuVendor }>()
for (const p of PARTS) {
  if (p.kind !== 'gpu' || p.vendor === 'integre') continue
  GPU_CHIPS.set(clean(p.chip).replace(/^(?:rtx|gtx|rx|arc) /, ''), { chip: p.chip, vendor: p.vendor })
}
const CPU_KEYS = new Map(PARTS.filter((p) => p.kind === 'cpu').map((p) => [p.id.slice(4), p.id]))

const MODEL =
  /\b(geforce rtx|geforce|rtx|gtx|radeon rx|radeon|rx|arc|ryzen [3579]|ryzen|core ultra [579]|core i[3579]|ultra [579]|i[3579])?[- ]?([abxz]\d{3}|\d{3,5})[ -]?(x3d|xtx|xt|ti|super|kf|k|f|x|s)?\b/g
const GPU_PREFIX = /^(?:geforce|rtx|gtx|radeon|rx|arc)/
const CPU_PREFIX = /^(?:ryzen|core|ultra|i\d)/
const PRICED = /^\s*(?:k\b)?\s*(?:€|euros?\b|eur\b|e\b|balles?\b|boules?\b)/

interface ModelHit {
  at: number
  end: number
  slot: 'gpu' | 'cpu' | 'board'
  chip?: { chip: string; vendor: GpuVendor }
  cpu?: { id: string; asked?: string }
  unknown?: string
}

function findModels(text: string): ModelHit[] {
  return [...text.matchAll(MODEL)].flatMap((m): ModelHit[] => {
    const prefix = m[1] ?? ''
    const num = m[2]!
    const suffix = m[3] === 's' ? 'super' : (m[3] ?? '')
    const at = m.index
    const end = at + m[0].length
    // « B650 », « X870 » : un chipset, donc une carte mère. Seule la B580 est une carte graphique.
    const letter = /^[a-z]/.test(num)
    if (letter && !GPU_PREFIX.test(prefix) && !GPU_CHIPS.has(num)) return [{ at, end, slot: 'board' }]
    const gpuSaid = GPU_PREFIX.test(prefix) || ['xt', 'xtx', 'ti', 'super'].includes(suffix) || letter
    const cpuSaid = CPU_PREFIX.test(prefix) || ['x3d', 'kf', 'k', 'f', 'x'].includes(suffix)
    // « 3600 € » est un prix, pas un Ryzen 5 3600.
    if (!gpuSaid && !cpuSaid && PRICED.test(text.slice(end))) return []
    const said = m[0]
      .trim()
      .toUpperCase()
      .replace(/^I(\d)/, 'i$1')
      .replace(/^(?:RYZEN|CORE|ULTRA|GEFORCE|RADEON)/, (w) => w[0] + w.slice(1).toLowerCase())
    if (!cpuSaid && (gpuSaid || num.length >= 4)) {
      const key = suffix ? `${num} ${suffix}` : num
      // « 9060 » tout court : la seule puce du catalogue qui porte ce numéro.
      const near = [...GPU_CHIPS.keys()].filter((k) => k.startsWith(`${num} `))
      const chip = GPU_CHIPS.get(key) ?? (!suffix && near.length === 1 ? GPU_CHIPS.get(near[0]!) : undefined)
      if (chip) return [{ at, end, slot: 'gpu', chip }]
      if (gpuSaid) return [{ at, end, slot: 'gpu', unknown: said }]
    }
    if (cpuSaid || num.length >= 4) {
      const id = CPU_KEYS.get(num + suffix)
      if (id) return [{ at, end, slot: 'cpu', cpu: { id } }]
      // Au plus proche quand le voisin est évident : la version sans puce graphique, ou la version X.
      const guesses = suffix === 'k' ? [`${num}kf`] : suffix === 'kf' ? [`${num}k`] : suffix === 'f' || suffix === 'x' ? [num] : suffix ? [] : [`${num}f`, `${num}x`]
      const guess = guesses.map((g) => CPU_KEYS.get(g)).find(Boolean)
      if (guess) return [{ at, end, slot: 'cpu', cpu: { id: guess, asked: said } }]
      if (cpuSaid) return [{ at, end, slot: 'cpu', unknown: said }]
    }
    return []
  })
}

// --- Jeux.

// Chaque jeu de GAMES doit avoir sa ligne ici (vérifié par les tests) ; l'ordre décide du jeu montré en premier.
const GAME_WORDS: [string, string][] = [
  ['cs2', String.raw`\bcs2\b`],
  ['valorant', 'valorant'],
  ['lol', String.raw`league of legends?|\blol\b`],
  ['rocketleague', 'rocket ?league'],
  ['fortnite', 'fortnite'],
  ['apex', String.raw`\bapex\b`],
  ['bf6', String.raw`battlefield ?(?:6|vi)\b|\bbf ?6\b`],
  ['arcraiders', String.raw`\barc ?raiders?\b`],
  ['mhwilds', String.raw`monster hunter wilds|\bmh ?wilds\b`],
  ['bo7', String.raw`black ops ?(?:7|vii)\b|\bbo ?7\b`],
  ['warzone', 'warzone'],
  // « call of duty » ou « black ops » seuls visent Black Ops 6, sauf si Warzone ou Black Ops 7 est cité.
  ['cod', String.raw`^(?![\s\S]*(?:warzone|black ops ?(?:7|vii)\b|\bbo ?7\b))[\s\S]*(?:\bcod\b|call of duty|black ops)`],
  ['minecraft', 'minecraft?'],
  ['gta6', String.raw`\bgta ?(?:6|vi)\b`],
  ['gta5', String.raw`\bgta(?! ?(?:6|vi)\b) ?(?:5|v)?\b`],
  ['cyberpunk', 'cyber ?punk'],
  ['eldenring', 'elden ?ring'],
  ['rdr2', String.raw`red dead|\brdr ?2?\b`],
  ['bg3', 'baldur'],
  ['starfield', 'starfield'],
  ['hogwarts', 'hogwarts'],
]

const COMPETITIVE = ['cs2', 'valorant', 'lol']

// --- Budgets.

const UNIT = String.raw`€|euros?\b|eur\b|e\b|balles?\b|boules?\b`
const NUM = String.raw`\d{1,2}[ .]\d{3}(?!\d)|\d{1,5}(?:[,.]\d+)?`
// Rien de collé derrière : « 4000d » est un boîtier, pas 4 000 €.
const MONEY = new RegExp(String.raw`\b(${NUM})\s*(k\b)?\s*(${UNIT})?(?![a-z\d])`, 'g')
/** Ce qui suit un nombre qui n'est pas un prix. */
const NOT_MONEY = /^\s*(?:go|gb|g\b|giga|to|tb|tera|hz|fps|ips|images?|i\/s|pouces?|"|''|p\b|w\b|watts?|mhz|mm|cm|%|x3d|xt|ti|super)/
const AMOUNT = String.raw`(?:${NUM})\s*(?:k\b)?\s*(?:${UNIT})?`
/** « entre 800 et 1000 », « 800-1000 € » : on garde le haut de la fourchette. */
const RANGE = new RegExp(String.raw`\b(?:entre|de)\s+${AMOUNT}\s*(?:et|a|-)\s*(${AMOUNT})|\b${AMOUNT}\s*[-/]\s*(${AMOUNT})`, 'g')
const TOTAL = /tout compris|tout inclus|au total|en tout|avec (?:l'|un |mon |le |son )?(?:ecran|setup)|ecran compris|setup compris|pc \+ ecran|setup complet/

/** Mots qui, juste avant un nombre seul, en font une mesure et pas un prix. */
const MEASURED = new RegExp(String.raw`(?:\bddr\d|\bram|memoire|\baio|ventirad|water ?cool\w*|\bmhz|${BRANDS.map((b) => b.re.source).join('|')})\s*$`)

function toNumber(raw: string, k: boolean): number {
  const s = raw.trim()
  if (k) return Math.round(parseFloat(s.replace(',', '.')) * 1000)
  return parseInt(s.replace(/[ .]/g, ''), 10)
}

/** Ajoute une marque voulue à une pièce. */
const want = (brands: BrandWish, slot: Slot | 'all', brand: string) => {
  const list = brands[slot] ?? []
  if (!list.includes(brand)) brands[slot] = [...list, brand]
}

const BRAND_NAME = { amd: 'AMD', intel: 'Intel', nvidia: 'Nvidia' } as const

// --- Demandes relatives : elles partent de la config actuelle.

// Un ordre explicite : « 32 Go au lieu des 16 par défaut » ou « le reset du bios » ne remettent rien à zéro.
const RESET = String.raw`remet\w* (?:tout )?(?:par defaut|a zero)|(?:tout|tous les reglages) par defaut|reinitialis\w*|repar\w* (?:de|a) zero|recommenc\w* (?:tout|a zero|de zero)|efface tout|tout effacer|^\s*(?:on )?(?:recommenc\w*|reset)\s*[!.]*\s*$`
/** Articles et possessifs empilés : « de la », « ma », « un peu de »… */
const ARTICLES = String.raw`(?:(?:les?|la|des|du|de|ma|mon|mes|ta|ton|tes|sa|son|un|une|peu|encore) |l'|d')*`
const MORE = String.raw`plus d(?:e |')|davantage d(?:e |')|augment\w*|monte\w*|double\w*|rajout\w*|ajout\w*|plus gro(?:s|sse)|plus grande?|max(?:imum)? d(?:e |')`
const LESS = String.raw`moins d(?:e |')|baiss\w*|redui\w*|diminu\w*|enlev\w*|retir\w*|plus petite?`
const RAM_STEPS = [16, 32, 64] as const
const DISK_STEPS = [500, 1000, 2000]
/** Fin de ce qu'on garde : la proposition, sauf « et le processeur » qui continue la liste. */
const KEEP_END =
  /[,;!?.]|\s(?:mais|puis|plus|avec)\s|\set (?!(?:le |la |l'|les |mon |ma |mes |son |sa )?(?:carte|processeur|proc|cpu|gpu|cg|boitier|alim|ram|memoire|barrettes|ssd|disque|ventirad|refroidi|ecran|moniteur|clavier|souris|casque|chaise|fauteuil|bureau|micro|webcam|tapis|enceinte|lampe|bras))/
const UP = String.raw`meilleur\w*|plus puissant\w*|plus perf\w*|plus rapide\w*|plus fort\w*|plus gros(?:se)?|haut de gamme|monte\w* en gamme|un cran au[- ]dessus|upgrade\w*`
const POWER = String.raw`plus puissant\w*|plus perf\w*|plus de (?:fps|puissance|perf\w*|images)|plus d'images|meilleures? perf\w*|plus fluide|monte\w* en gamme|un cran au[- ]dessus|\bupgrade\w*|\bboost\w*`
const CHEAPER = String.raw`moins cher\w*|trop cher\w*|(?:baiss|redui|diminu)\w* (?:un peu )?(?:le |mon |du |les )?(?:budget|prix)|moins de budget|budget (?:plus )?(?:bas|serre|reduit)|economi\w*|moins couteu\w*|plus abordable|coute moins`
const PRICIER = String.raw`(?:monte|augment)\w* (?:un peu )?(?:le |mon )?budget|plus de budget|budget plus (?:haut|eleve|gros)|rallonge\w*|mets? le paquet|(?<!\b(?:pas|sans|jamais|ne(?: \w+)?) )\bplus cher\w*`
/** « Pas plus cher », « même budget » : le budget ne monte pas, même si une pièce demandée coûte plus. */
const SAME_PRICE = String.raw`\b(?:pas|sans|jamais|ne(?: \w+)?) plus cher|meme (?:budget|prix)|sans (?:depasser|augmenter|monter) (?:le |mon )?budget`
/** Mots qui parlent du PC : un « moins cher » dit avec eux vise le budget du PC. */
const PC_TALK = String.raw`\b(?:pc|ordi\w*|config\w*|tour)\b|${SLOT_WORDS.filter(([s]) => isKind(s)).map(([, w]) => w).join('|')}`

/** Comprend les phrases courantes sans appeler Claude : marques, modèles, jeux, budgets, goûts. */
export function parseWishes(input: string, current?: Now): Wishes {
  const text = clean(input)
  const prefs: Partial<Prefs> = {}
  const caps: Wishes['caps'] = {}
  const understood: string[] = []
  const missed: string[] = []
  const parts: string[] = []
  const gear: string[] = []
  const add: Category[] = []
  const drop: Category[] = []
  // « Remets par défaut, mais en blanc » : le reste de la phrase part des réglages de départ.
  const reset = new RegExp(RESET).test(text)
  const now: Now = reset ? { prefs: DEFAULT_PREFS } : (current ?? { prefs: DEFAULT_PREFS })
  const build = now.build
  const sees = (slot: Slot) => (isKind(slot) ? !!build : !!now.gear) && (now.seen?.(slot) ?? true)
  /** Ce qu'on ne peut pas faire sur un article masqué : le poser le révélerait (adresse, réponse). */
  const hidden = (what: string, slot: Slot) => miss(t(isKind(slot) ? 'wish.hiddenPc' : 'wish.hiddenSetup', { what }))
  const notSold = (what: string) => t('wish.notInCatalog', { what })
  const nothingYet = (what: string) => t('wish.nothingYet', { what })
  /** Ce que coûtent en plus les pièces posées par la demande : le budget du PC suit. */
  let extra = 0
  /** Les pièces qui coûtent ce surcoût, pour le dire quand le budget ne suit pas. */
  const costly: string[] = []
  const has = (pattern: string) => new RegExp(pattern).test(text)
  const refuses = (word: string) => has(`${NO}${ARTICLE}(?:${word})`)
  const say = (what: string) => void (understood.includes(what) || understood.push(what))
  const miss = (what: string) => void (missed.includes(what) || missed.push(what))
  if (reset) say(t('wish.reset'))

  // Propositions : une marque vise la pièce nommée dans la même proposition.
  const cuts = [0, ...[...text.matchAll(/[,;!?\n]|\.(?!\d|\s*skill)|\s(?:et|mais|avec|puis|plus)\s/g)].map((m) => m.index), text.length]
  const clauseOf = (i: number) => {
    let n = 0
    while (n < cuts.length - 2 && cuts[n + 1]! <= i) n++
    return n
  }
  const clauseText = (i: number) => text.slice(cuts[clauseOf(i)], cuts[clauseOf(i) + 1])
  const negated = (i: number) => new RegExp(`${NO}${ARTICLE}$`).test(text.slice(cuts[clauseOf(i)], i))

  // Modèles précis
  const models = findModels(text)
  let free = text
  for (const m of [...models].reverse()) free = free.slice(0, m.at) + ' '.repeat(m.end - m.at) + free.slice(m.end)
  for (const m of models) {
    if (m.unknown) miss(notSold(m.unknown))
    else if (m.chip && !prefs.gpuChip) {
      prefs.gpuChip = m.chip.chip
      prefs.gpuBrand = m.chip.vendor
      say(m.chip.chip)
    } else if (m.cpu && !parts.length) {
      const cpu = findPart(m.cpu.id)!
      parts.push(cpu.id)
      if (cpu.kind === 'cpu') prefs.cpuBrand = cpu.vendor
      say(m.cpu.asked ? t('wish.closest', { name: cpu.name, asked: m.cpu.asked }) : cpu.name)
    }
  }

  // Marques des processeurs et cartes graphiques
  const vendor = (kind: 'gpu' | 'cpu', value: GpuVendor) => {
    if (kind === 'cpu' && value !== 'nvidia') prefs.cpuBrand ??= value
    if (kind === 'gpu') prefs.gpuBrand ??= value
  }
  for (const m of text.matchAll(/\b(?:nvidia|geforce|rtx|gtx|amd|intel|ryzen|rx)\b|radeon|\brx\d|\bcore (?:i\d|ultra)|\bi[3579][- ]?\d{3,5}/g)) {
    const word = m[0]
    const no = negated(m.index)
    const clause = clauseText(m.index)
    // « gpu amd cpu intel » : chaque marque va à la pièce nommée le plus près, celle d'avant à égalité.
    const start = cuts[clauseOf(m.index)]!
    const end = m.index + word.length
    const gap = (re: RegExp) =>
      Math.min(
        ...[...clause.matchAll(re)].map((w) => {
          const at = start + w.index
          const stop = at + w[0].length
          return stop <= m.index ? m.index - stop : at >= end ? at - end + 0.5 : Infinity
        }),
      )
    const toGpu = gap(/cartes? graphiques?|\bcg\b|\bgpu\b|\bcarte\b(?! mere)|\barc\b/g) < gap(/processeur|\bcpu\b|\bproc\b/g)
    if (/nvidia|geforce|rtx|gtx/.test(word)) vendor('gpu', no ? 'amd' : 'nvidia')
    else if (/radeon|rx/.test(word)) vendor('gpu', no ? 'nvidia' : 'amd')
    else if (word === 'ryzen') vendor('cpu', no ? 'intel' : 'amd')
    else if (/core|^i\d/.test(word)) vendor('cpu', no ? 'amd' : 'intel')
    else if (word === 'amd') {
      // « AMD » tout seul : on parle presque toujours du processeur.
      if (toGpu) vendor('gpu', no ? 'nvidia' : 'amd')
      else if (!no && /(?:full|tout|que de l'|100 ?%) ?amd/.test(clause)) {
        vendor('cpu', 'amd')
        vendor('gpu', 'amd')
      } else vendor('cpu', no ? 'intel' : 'amd')
    } else if (word === 'intel') {
      if (toGpu) vendor('gpu', no ? 'nvidia' : 'intel')
      else vendor('cpu', no ? 'amd' : 'intel')
    }
  }
  if (prefs.cpuBrand && prefs.cpuBrand !== 'indifferent' && !parts.length) say(t('wish.cpuBrand', { brand: BRAND_NAME[prefs.cpuBrand] }))
  if (prefs.gpuBrand && prefs.gpuBrand !== 'indifferent' && !prefs.gpuChip) say(t('wish.gpuBrand', { brand: BRAND_NAME[prefs.gpuBrand] }))

  // Marques des autres pièces et accessoires
  const slots = SLOT_WORDS.flatMap(([slot, w]) => [...text.matchAll(new RegExp(w, 'g'))].map((m) => ({ slot, at: m.index, end: m.index + m[0].length })))
  for (const m of models) if (!m.unknown) slots.push({ slot: m.slot, at: m.at, end: m.end })
  const brands: BrandWish = {}
  const avoid: string[] = []
  for (const { brand, re } of BRANDS) {
    for (const m of text.matchAll(re)) {
      const end = m.index + m[0].length
      const here = clauseOf(m.index)
      const near = slots
        .filter((s) => (s.end <= m.index || s.at >= end) && clauseOf(s.at) === here)
        .sort((a, b) => Math.abs(a.at - m.index) - Math.abs(b.at - m.index))[0]
      // « pas de carte mère Asus » : le refus porte sur la pièce, donc sur la marque qui la suit.
      if (negated(m.index) || (near && near.end <= m.index && negated(near.at))) {
        if (!avoid.includes(brand)) avoid.push(brand)
        say(t('wish.without', { brand }))
        continue
      }
      if (!near) {
        want(brands, 'all', brand)
        say(brand)
      } else if (CARRIES.get(brand)!.has(near.slot)) {
        want(brands, near.slot, brand)
        say(t('wish.slotBrand', { slot: slotLabel(near.slot), brand }))
      } else miss(notSold(t('wish.slotBrand', { slot: slotLabel(near.slot), brand })))
    }
  }
  for (const [brand, re] of ABSENT) if (has(String.raw`\b(?:${re})\b`)) miss(notSold(brand))
  if (has(String.raw`peu importe (?:la |les )?marques?|n'importe quelle marque|toutes (?:les )?marques|oublie (?:les |la )?marques?|marques? indifferentes?`)) {
    Object.assign(prefs, { brands: {}, avoidBrands: [], gpuChip: '', gpuBrand: 'indifferent', cpuBrand: 'indifferent' })
    say(t('wish.anyBrand'))
  } else {
    if (Object.keys(brands).length) prefs.brands = brands
    if (avoid.length) prefs.avoidBrands = avoid
  }

  // Couleur
  const white = String.raw`blanc(?:he|s|hes)?\b|\bwhite\b|\bclair\b`
  const black = String.raw`noir(?:e|s|es)?\b|\bblack\b(?! ops)|\bsombre\b`
  if (has(`\\b(?:${white})`) && !refuses(white)) {
    prefs.color = 'blanc'
    say(t('wish.white'))
  } else if (has(`\\b(?:${black})`) && !refuses(black)) {
    prefs.color = 'noir'
    say(t('wish.black'))
  } else if (refuses(white)) {
    prefs.color = 'noir'
    say(t('wish.notWhite'))
  } else if (refuses(black)) {
    prefs.color = 'blanc'
    say(t('wish.notBlack'))
  } else if (has(String.raw`change\w* (?:de |la |le )?(?:couleur|coloris)|autre couleur|inverse\w* (?:la |les )?couleurs?|couleur inverse`)) {
    // On ne vend que du noir et du blanc : changer de couleur, c'est passer à l'autre.
    const was = now.prefs.color !== 'indifferent' ? now.prefs.color : sees('case') && build?.parts.case.look === 'blanc' ? 'blanc' : 'noir'
    prefs.color = was === 'blanc' ? 'noir' : 'blanc'
    say(t('wish.colorIs', { color: t(prefs.color === 'blanc' ? 'wish.white' : 'wish.black') }))
  }
  for (const m of text.matchAll(/\b(rose|pink|rouge|bleue?|verte?|violette?|jaune|orange|grise?|argentee?|doree?)s?\b/g)) miss(t('wish.onlyBW', { color: m[1]! }))

  // Jeux
  const games = GAME_WORDS.filter(([, w]) => has(w)).map(([id]) => GAMES.find((g) => g.id === id)!)
  for (const g of games) {
    if (g.pc) say(g.name)
    else miss(t('wish.notOnPc', { game: g.name }))
  }
  const shown = games.find((g) => g.pc && g.anchors.length > 0)

  // Usage
  const usage: [Prefs['usage'], string, Key][] = [
    ['esport', String.raw`e-?sport|competiti\w*|\bcompet\w*|\bcs2\b|\branked\b|tryhard`, 'wish.usage.esport'],
    ['stream', 'stream|twitch|diffus', 'wish.usage.stream'],
    ['creation', String.raw`montage|premiere pro|adobe premiere|sur premiere|davinci|after effects|blender|photoshop|rendu|creation|\b3d\b|graphis`, 'wish.usage.creation'],
    ['ia', String.raw`\bia\b|intelligence artificielle|\bllm\b|stable diffusion|machine learning`, 'wish.usage.ia'],
    ['bureau', String.raw`bureautique|\bword\b|\bexcel\b|internet|etudes|mails?\b|travail`, 'wish.usage.bureau'],
    // « Plus de fps » demande de la puissance, pas un changement d'usage.
    ['jeux', String.raw`\bjou|\bjeu|gam(?:er|ing)|(?<!plus de )\bfps\b`, 'wish.usage.jeux'],
  ]
  const foundUsage = usage.find(([, pattern]) => has(pattern))
  // « Plus de fps » sur une config esport : on reste en esport.
  if (foundUsage && !(foundUsage[0] === 'jeux' && now.prefs.usage === 'esport' && current)) prefs.usage = foundUsage[0]
  // Les jeux qu'on joue surtout en classé visent l'esport ; Fortnite ou Warzone restent des jeux de tous les jours.
  if (games.some((g) => COMPETITIVE.includes(g.id)) && (!prefs.usage || prefs.usage === 'jeux')) prefs.usage = 'esport'
  else if (games.length && !prefs.usage) prefs.usage = 'jeux'

  // Définition
  // « 2k » est une définition, sauf dans « 1,2k », « 1k2 » ou « 2k € ».
  const kRes = (n: number) => String.raw`(?<![\d.,])\b${n}k\b(?!\s*(?:${UNIT}))`
  if (has(String.raw`${kRes(4)}|\b2160p?\b|\buhd\b`)) prefs.resolution = '4k'
  else if (has(String.raw`\b1440p?\b|${kRes(2)}|\bqhd\b|\b2560`)) prefs.resolution = '1440p'
  else if (has(String.raw`\b1080p?\b|full ?hd|\bfhd\b`)) prefs.resolution = '1080p'

  // Images par seconde visées
  const fps =
    text.match(/\b(\d{2,3})\s*(?:hz|fps|ips|images?(?: par seconde| ?\/ ?s)?|i\/s)(?![a-z])/) ??
    (games.length ? text.match(/\b(?:a|en|sur)\s+(\d{2,3})\b(?!\s*(?:€|e\b|euros?|balles?|go|gb|to|p\b|k\b|pouces?))/) : null)
  const target = fps ? Number(fps[1]) : 0
  if (target >= 200) {
    // Des centaines d'images par seconde : c'est le terrain du processeur, en 1080p.
    if (!prefs.usage || prefs.usage === 'jeux') prefs.usage = 'esport'
    prefs.resolution ??= '1080p'
    say(t('unit.fps', { n: target }))
  }
  if (target && /hz/.test(fps![0])) miss(t('wish.hzNoSort', { n: target }))
  else if (target >= 30 && target < 200) miss(t('wish.fpsSee', { n: target }))
  if (prefs.usage) say(t(usage.find(([u]) => u === prefs.usage)![2]))
  if (prefs.resolution) say(prefs.resolution)

  // Écran
  const screen: ScreenWish = {}
  const inches = text.match(/\b(\d{2})(?:[.,]\d)?\s*(?:pouces?|"|''|po\b|inch)/)
  if (inches) {
    const n = Number(inches[1])
    if (GEAR.some((g) => g.category === 'ecran' && g.shape.inches === n)) {
      screen.inches = n
      say(t('wish.inches', { n }))
    } else miss(notSold(t('wish.inches', { n })))
  }
  const bigger = has(String.raw`(?:plus grand|plus gros|grand|agrandi\w*)\s*${ARTICLE}(?:ecran|moniteur)|(?:ecran|moniteur)\s*plus (?:grand|gros)`)
  const smaller = has(String.raw`plus petit\s*${ARTICLE}(?:ecran|moniteur)|(?:ecran|moniteur)\s*plus petit`)
  if (!inches && (bigger || smaller)) {
    // Un cran de taille au-dessus ou en dessous de l'écran actuel, parmi les tailles qu'on vend.
    const sizes = [...new Set(gearOf('ecran').map((g) => g.shape.inches!))].sort((a, b) => a - b)
    const at = (sees('ecran') ? now.gear?.lines.find((l) => l.category === 'ecran')?.item.shape.inches : undefined) ?? now.prefs.screen.inches ?? 24
    const n = bigger ? sizes.find((s) => s > at) : sizes.filter((s) => s < at).at(-1)
    if (n) {
      screen.inches = n
      say(t('wish.inches', { n }))
    } else miss(t(bigger ? 'wish.biggest' : 'wish.smallest', { n: at }))
  }
  if (has(String.raw`\b(?:qd-?)?oled\b`)) {
    screen.oled = true
    say(t('wish.oled'))
  }
  if (has(String.raw`ultra ?wide|ultra ?large|tres large|21[:/]9`)) {
    screen.ultrawide = true
    say(t('wish.ultrawide'))
  }
  if (has(String.raw`incurve|curved|\bcourbe`)) {
    screen.curved = true
    say(t('wish.curved'))
  }
  if (Object.keys(screen).length) prefs.screen = screen
  if (has(String.raw`sans fil|wireless`)) {
    prefs.wireless = true
    say(t('wish.wireless'))
  }

  // Mémoire et stockage : une taille (« 32 Go ») ou un pas (« plus de mémoire ») depuis ce qui est déjà là.
  const shops = now.prefs.stores
  const priceOf = (x: Item & { kind?: Kind }) => bestOffer(x, shops)?.price
  const cheapest = <K extends Kind>(kind: K, ok: (p: PartOf<K>) => boolean) =>
    partsOf(kind)
      .filter((p) => ok(p) && priceOf(p) !== undefined)
      .sort((a, b) => priceOf(a)! - priceOf(b)!)[0]
  const more = (w: string) => has(String.raw`(?:${MORE})\s*${ARTICLES}(?:${w})|(?:${w})\s*(?:en plus|plus grosse?s?|plus gros|plus grande?s?|superieure?s?)`)
  const less = (w: string) => has(String.raw`(?:${LESS})\s*${ARTICLES}(?:${w})|(?:${w})\s*(?:en moins|plus petite?s?)`)
  /** Un pas vers le haut ou le bas, ou la taille dite, parmi celles qu'on vend. */
  const sized = (steps: readonly number[], has: number, said: number | undefined, w: string, name: string, unit: (n: number) => string) => {
    if (said !== undefined) return said
    if (more(w)) {
      const next = steps.find((n) => n > has)
      if (next) return next
      miss(t('wish.maxed', { what: t('wish.moreOf', { name }), size: unit(has) }))
    } else if (less(w)) {
      const prev = steps.filter((n) => n < has).at(-1)
      if (prev) return prev
      miss(t('wish.mined', { what: t('wish.lessOf', { name }), size: unit(has) }))
    }
    return undefined
  }
  const giga = (n: number) => (n >= 1000 ? t('unit.tb', { n: n / 1000 }) : t('unit.gb', { n }))
  /** Prix payé aujourd'hui pour une pièce de la config. */
  const paid = (kind: Kind) => build?.lines.find((l) => l.part.kind === kind)?.price ?? 0
  /** Une demande relative ne fait pas payer le reste : la bonne pièce est posée, et le budget suit si elle coûte plus. */
  const resize = (kind: 'ram' | 'ssd', gb: number) => {
    if (!sees(kind) || build!.parts[kind].gb === gb) return
    const at = build!.parts[kind]
    const fit = partsOf(kind)
      .filter((p) => p.gb === gb && priceOf(p) !== undefined && (p.kind !== 'ram' || p.type === build!.parts.board.ram))
      .sort((a, b) => Number(a.look !== at.look) - Number(b.look !== at.look) || priceOf(a)! - priceOf(b)!)[0]
    if (!fit) return
    parts.push(fit.id)
    const more = priceOf(fit)! - paid(kind)
    if (more > 0) {
      extra += more
      costly.push(t(kind === 'ram' ? 'wish.costly.ram' : 'wish.costly.ssd'))
    }
  }

  const RAM_W = String.raw`\bram\b|memoire(?! vid)|barrettes?|\bddr\d`
  // « RTX 5060 Ti 16 Go », « 16 Go de VRAM » : la mémoire de la carte graphique, pas celle du PC.
  const gpuSizes = (i: number) => {
    const clause = clauseText(i)
    const gpuHere = /cartes? graphiques?|\bcg\b|\bgpu\b|\brtx\b|\bgtx\b|\brx\b|\barc\b|radeon|geforce|vram|gddr/.test(clause) || models.some((m) => m.slot === 'gpu' && clauseOf(m.at) === clauseOf(i))
    return gpuHere && !new RegExp(RAM_W).test(clause)
  }
  const ramSaid = [...text.matchAll(/\b(16|32|64)\s*(?:go|gb|g|giga)\b(?!\s*(?:de |d')?(?:stockage|ssd|disque|vram|gddr))/g)].find((m) => !gpuSizes(m.index))
  // « plus de 16 Go » : au-dessus de 16, donc 32.
  const ramAbove = [...text.matchAll(/\bplus de (16|32) ?(?:go|gb)\b(?!\s*(?:de |d')?(?:stockage|ssd|disque|vram|gddr))/g)].find((m) => !gpuSizes(m.index))
  const ram = sized(
    RAM_STEPS,
    Math.max(now.prefs.minRam, sees('ram') ? build!.parts.ram.gb : 0),
    ramAbove ? RAM_STEPS.find((n) => n > Number(ramAbove[1])) : ramSaid ? Number(ramSaid[1]) : undefined,
    RAM_W,
    t('wish.memory'),
    giga,
  )
  if (ram) {
    prefs.minRam = ram as Prefs['minRam']
    say(t('wish.ramIs', { n: ram }))
    // La mémoire voulue n'est qu'un plancher : sans barrettes posées, « moins » ne changerait rien.
    resize('ram', ram)
  }

  const DISK_W = String.raw`stockage|\bssd\b|disques?|\bnvme\b`
  const diskSaid = text.match(/\b(\d)\s*(?:to|tb|tera)\b|\b(500|1000|2000)\s*(?:go|gb)\b/)
  const diskAsked = diskSaid ? (diskSaid[1] ? Number(diskSaid[1]) * 1000 : Number(diskSaid[2])) : undefined
  if (diskAsked && !DISK_STEPS.includes(diskAsked)) miss(t('wish.diskRange', { size: giga(diskAsked) }))
  const disk = sized(
    DISK_STEPS,
    Math.max(now.prefs.minStorage, sees('ssd') ? build!.parts.ssd.gb : 0),
    diskAsked && DISK_STEPS.includes(diskAsked) ? diskAsked : undefined,
    DISK_W,
    t('wish.storage'),
    giga,
  )
  if (disk) {
    prefs.minStorage = disk as Prefs['minStorage']
    say(t('wish.diskIs', { size: giga(disk) }))
    resize('ssd', disk)
  }

  // Options
  if (has(String.raw`silenc|discret|pas de bruit|sans bruit|calme|peu bruyant|pas (?:trop )?bruyant|moins bruyant|moins de bruit|fait moins de bruit`)) {
    prefs.quiet = true
    say(t('wish.quiet'))
  }
  if (has(String.raw`plus grand boitier|boitier plus grand|pas (?:besoin d'un pc )?compact|moins compact|grande tour|grand boitier`)) {
    prefs.compact = false
    say(t('wish.notCompact'))
  } else if (
    has(String.raw`compact|\bpetit(?:e)? (?:pc|boitier|tour|format)|\bmini[- ]?(?:pc|itx|tour)\b|micro ?atx|\bitx\b|format reduit|peu encombrant|moins encombrant|moins de place|plus petit|plus petite`) &&
    !smaller
  ) {
    prefs.compact = true
    say(t('wish.compact'))
  }
  // Watercooling, AIO, refroidissement liquide : un réglage à part, sinon le moteur ne peut pas l'appliquer.
  const LIQUID = String.raw`water ?cool\w*|\baio\b|all[- ]in[- ]one|refroidi\w* (?:a l'|par )?(?:eau|liquide)|\bliquide\b|\bwc\b`
  if (has(LIQUID)) {
    prefs.cooling = refuses(LIQUID) ? 'air' : 'liquide'
    say(prefs.cooling === 'liquide' ? t('wish.liquid') : t('wish.air'))
  } else if (has(String.raw`ventirad|refroidi\w* (?:a|par) (?:l')?air|air ?cool\w*`) && !refuses('ventirad')) {
    prefs.cooling = 'air'
    say(t('wish.air'))
  }
  if (has('wifi|bluetooth')) {
    prefs.wifi = !refuses('wifi')
    say(prefs.wifi ? t('wish.wifi') : t('wish.noWifi'))
  }
  if (has(String.raw`\b(?:a?rgb|leds?)\b|lumi(?:ere|neux|neuse)s?|neon|\bsobre\b`)) {
    prefs.rgb = refuses(String.raw`(?:a?rgb|leds?|lumi\w+)`) || has(String.raw`\bsobre\b|moins lumineu`) ? 'non' : 'oui'
    say(prefs.rgb === 'oui' ? t('wish.rgb') : t('wish.noRgb'))
  }

  // Magasins
  const names: Record<Store, string> = { amazon: 'amazon', leboncoin: String.raw`(?:le ?bon ?coin|\blbc\b)`, aliexpress: String.raw`(?:\bali ?express|\bali\b)` }
  const asked = STORES.filter((s) => has(names[s]) && !refuses(names[s]))
  const refused = STORES.filter((s) => refuses(names[s]))
  let stores: Store[] | undefined
  if (has('les trois|tous les (?:sites|magasins)|partout')) stores = [...STORES]
  else if (asked.length) stores = asked
  else if (refused.length) stores = STORES.filter((s) => !refused.includes(s))
  else if (has("(?:que|tout|uniquement|seulement) (?:du |de l')?neuf|pas d'occasion|sans occasion|neuf uniquement")) stores = ['amazon', 'aliexpress']
  else if (has("(?:que|tout|uniquement|seulement) (?:de l'|d')?occasion")) stores = ['leboncoin']
  if (stores?.length) {
    prefs.stores = stores
    say(stores.length === 3 ? t('wish.allStores') : stores.map((s) => STORE_INFO[s].label).join(t('common.and')))
  }

  // Garder une pièce : « garde la carte graphique et le processeur », « on garde l'écran ».
  for (const m of text.matchAll(/\b(?:garde|conserve|laisse|touche pas)\w*/g)) {
    const clause = text.slice(m.index).split(KEEP_END)[0]!
    for (const [slot, w] of SLOT_WORDS) {
      if (!new RegExp(w).test(clause)) continue
      const id = isKind(slot) ? build?.parts[slot].id : now.gear?.lines.find((l) => l.category === slot)?.item.id
      if (!id) miss(nothingYet(t('wish.keep', { slot: slotLabel(slot) })))
      else if (!sees(slot)) hidden(t('wish.keep', { slot: slotLabel(slot) }), slot)
      else {
        ;(isKind(slot) ? parts : gear).push(id)
        say(t('wish.kept', { slot: slotLabel(slot) }))
      }
    }
  }

  // Une autre marque pour une pièce précise.
  const closest = <T extends Item>(list: T[], price: number) =>
    list.filter((x) => priceOf(x) !== undefined).sort((a, b) => Math.abs(priceOf(a)! - price) - Math.abs(priceOf(b)! - price))[0]
  const other = text.search(/autre marque|change\w* (?:de |la )?marque|marque differente/)
  if (other >= 0) {
    const slot = SLOT_WORDS.find(([, w]) => new RegExp(w).test(clauseText(other)))?.[0]
    const line = slot && !isKind(slot) ? now.gear?.lines.find((l) => l.category === slot) : undefined
    if (!slot) miss(t('wish.otherBrandWhich'))
    else if (isKind(slot) ? !build : !line) miss(nothingYet(t('wish.otherBrandOf', { slot: slotLabel(slot) })))
    else if (!sees(slot)) hidden(t('wish.otherBrandOf', { slot: slotLabel(slot) }), slot)
    else if (slot === 'gpu') {
      // Pour une carte graphique, « la marque » qu'on change, c'est Nvidia ou AMD.
      const v = build!.parts.gpu.vendor === 'nvidia' ? 'amd' : 'nvidia'
      prefs.gpuBrand = v
      if (now.prefs.gpuChip) prefs.gpuChip = ''
      say(t('wish.gpuBrand', { brand: BRAND_NAME[v] }))
    } else if (slot === 'cpu') {
      const v = build!.parts.cpu.vendor === 'amd' ? 'intel' : 'amd'
      prefs.cpuBrand = v
      say(t('wish.cpuBrand', { brand: BRAND_NAME[v] }))
    } else if (isKind(slot)) {
      const at = build!.parts[slot]
      const alt = closest(
        partsOf(slot).filter((p) => p.brand !== at.brand && !NOT_BRANDS.has(p.brand) && (p.kind !== 'ram' || p.type === build!.parts.board.ram)),
        priceOf(at) ?? 0,
      )
      if (!alt) miss(t('wish.otherBrandNone', { slot: slotLabel(slot) }))
      else {
        parts.push(alt.id)
        say(t('wish.brandSwap', { slot: slotLabel(slot), brand: alt.brand, was: at.brand }))
      }
    } else {
      const alt = closest(
        gearOf(slot).filter((g) => g.brand !== line!.item.brand),
        priceOf(line!.item) ?? 0,
      )
      if (!alt) miss(t('wish.otherBrandNone', { slot: slotLabel(slot) }))
      else {
        gear.push(alt.id)
        say(t('wish.brandSwap', { slot: slotLabel(slot), brand: alt.brand, was: line!.item.brand }))
      }
    }
  }

  // Plus puissant : la pièce juste au-dessus dans le catalogue, et le budget qui va avec.
  const usageNow = prefs.usage ?? now.prefs.usage
  const better = (w: string) => has(String.raw`(?:${UP})\s*${ARTICLES}(?:${w})|(?:${w})\s*(?:${UP})`)
  const upgrade = (kind: 'gpu' | 'cpu', quiet = false): boolean => {
    const label = t(kind === 'gpu' ? 'wish.gpuUp' : 'wish.cpuUp')
    if (!build) {
      miss(nothingYet(label))
      return false
    }
    if (!sees(kind)) {
      hidden(label, kind)
      return false
    }
    const at = build.parts[kind]
    const work = ['creation', 'rendu3d', 'ia'].includes(usageNow)
    const score = (p: Cpu | Gpu) => (work ? p.work : p.game)
    const brand = kind === 'gpu' ? (prefs.gpuBrand ?? now.prefs.gpuBrand) : (prefs.cpuBrand ?? now.prefs.cpuBrand)
    const pool = (partsOf(kind) as (Cpu | Gpu)[]).filter(
        (p) =>
          score(p) > score(at) &&
          (brand === 'indifferent' || p.vendor === brand) &&
          p.vendor !== 'integre' &&
          priceOf(p) !== undefined &&
          (p.kind !== 'gpu' || at.kind !== 'gpu' || p.chip !== at.chip),
    )
    // Un processeur du même support d'abord : changer de carte mère et de mémoire coûte cher.
    const same = pool.filter((p) => p.kind === 'cpu' && at.kind === 'cpu' && p.socket === at.socket)
    // Jamais une pièce plus lente et plus chère qu'une autre du lot (9900X3D contre 9800X3D en jeu) : le cran au-dessus parmi les meilleurs rapports.
    const list = same.length ? same : pool
    const beaten = (p: Cpu | Gpu) =>
      list.some((q) => priceOf(q)! <= priceOf(p)! && score(q) >= score(p) && (priceOf(q)! < priceOf(p)! || score(q) > score(p)))
    const next = list.filter((p) => !beaten(p)).sort((a, b) => score(a) - score(b) || priceOf(a)! - priceOf(b)!)[0]
    if (!next) {
      if (!quiet) miss(brand !== 'indifferent' ? t('wish.topBrand', { what: label, brand: BRAND_NAME[brand] }) : t('wish.top', { what: label }))
      return false
    }
    // La carte passe par la puce voulue : le composeur bâtit le reste autour, sans compter deux fois le surcoût.
    if (next.kind === 'gpu') prefs.gpuChip = next.chip
    else parts.push(next.id)
    say(t('wish.partIs', { part: t(kind === 'gpu' ? 'wish.gpuWord' : 'wish.cpuWord'), name: next.kind === 'gpu' ? next.chip : next.name }))
    // Pour le processeur, le surcoût compte la carte mère ou la mémoire à changer avec lui.
    const more = next.kind === 'cpu' ? swap(build, now.prefs, next.id).total - build.total : priceOf(next)! - paid(kind)
    if (more > 0) {
      extra += more
      costly.push(t(kind === 'gpu' ? 'wish.costly.gpu' : 'wish.costly.cpu'))
    }
    return true
  }
  const gpuUp = better(String.raw`carte graphique|\bcg\b|\bgpu\b`)
  const cpuUp = better(String.raw`processeur|\bcpu\b|\bproc\b`)
  if (gpuUp) upgrade('gpu')
  if (cpuUp) upgrade('cpu')
  // Sans pièce nommée : le processeur fait les images par seconde en esport, la carte graphique ailleurs ; l'autre si la première est au plus haut.
  if (!gpuUp && !cpuUp && has(POWER)) {
    const first = usageNow === 'esport' || usageNow === 'bureau' ? 'cpu' : 'gpu'
    if (!upgrade(first, true)) upgrade(first === 'cpu' ? 'gpu' : 'cpu')
  }

  // Accessoires cités : ajoutés au setup s'ils n'y sont pas, retirés s'ils sont refusés.
  const setup = now.categories ?? DEFAULT_CATEGORIES
  const present: string[] = []
  for (const [c, w] of GEAR_WORDS) {
    const m = new RegExp(String.raw`\b(?:${w})s?\b`).exec(text)
    if (!m) continue
    if (c === 'micro' && /micro ?atx|casque\s+(?:avec|et|sans|\+)\s+(?:un |le )?micro/.test(text)) continue
    // « Pour le bureau » parle du travail, pas du meuble.
    if (c === 'bureau' && !/\b(?:un|nouveau|ajout\w* (?:un )?|rajout\w* (?:un )?|avec un|sans|pas de) bureau\b/.test(text)) continue
    if (negated(m.index)) {
      // « Pas de clavier Razer » refuse la marque, pas le clavier.
      if (setup.includes(c) && !BRANDS.some((b) => new RegExp(b.re.source).test(clauseText(m.index)))) {
        drop.push(c)
        say(t('wish.removed', { slot: slotLabel(c) }))
      }
    } else if (!setup.includes(c)) {
      add.push(c)
      say(t('wish.added', { slot: slotLabel(c) }))
    } else present.push(slotLabel(c))
  }
  const facts = (g: Gear) => clean(g.facts.join(' '))
  /** Le meilleur accessoire qui répond à la demande dans sa part du budget, sinon le moins cher. */
  const pickGear = (c: Category, ok: (g: Gear) => boolean, label: string) => {
    if (now.seen && !now.seen(c)) return hidden(label, c)
    const color = prefs.color ?? now.prefs.color
    const share = splitBudget(prefs.gearBudget ?? now.prefs.gearBudget, [...new Set([...setup, c])])[c] ?? 0
    const sold = gearOf(c).filter((g) => ok(g) && priceOf(g) !== undefined)
    const taste = (g: Gear) => g.rank + (g.look === color ? 9 : 0)
    const best = sold.filter((g) => priceOf(g)! <= share).sort((a, b) => taste(b) - taste(a))[0] ?? sold.sort((a, b) => priceOf(a)! - priceOf(b)!)[0]
    if (!best) return miss(t('wish.noneInStores', { what: label }))
    gear.push(best.id)
    say(label)
  }
  if (has(String.raw`\bmeca(?:nique)?s?\b`)) pickGear('clavier', (g) => /\bmecanique/.test(facts(g)), t('wish.mechKeyboard'))
  if (has(String.raw`(?:chaise|fauteuil)[^,.;]*\bergo|\bergo\w*[^,.;]*(?:chaise|fauteuil)|(?:chaise|fauteuil) de bureau|bon pour le dos|mal au dos`))
    pickGear('chaise', (g) => !/baquet/.test(facts(g)), t('wish.ergoChair'))
  if (has(String.raw`souris[^,.;]*\bergo|\bergo\w*[^,.;]*souris|souris verticale`)) pickGear('souris', (g) => /ergonomique|verticale/.test(facts(g)), t('wish.ergoMouse'))

  // Alimentation : « 850 W » fixe un plancher.
  const watts = text.match(/\b(\d{3,4})\s*(?:w|watts?)\b/)
  if (watts) {
    const n = Number(watts[1])
    const psu = cheapest('psu', (p) => p.watts >= n)
    if (!psu) miss(t('wish.psuMax', { n, max: Math.max(...partsOf('psu').map((p) => p.watts)) }))
    else if (build && !sees('psu')) hidden(t('wish.psu', { n }), 'psu')
    else {
      say(t('wish.psuIs', { n }))
      if (build && build.parts.psu.watts < n) parts.push(psu.id)
    }
  }

  // « Pour mon fils » : rien à régler, mais on montre qu'on a lu.
  const who = text.match(
    /\bpour (mon|ma|mes) (petit[- ]fils|petite[- ]fille|fils|fille|frere|soeur|sœur|neveu|niece|cousin|cousine|copine|copain|enfants?|gamin|gamine|ado|pere|mere|femme|mari|potes?)\b/,
  )
  if (who) say(t('wish.forWho', { who: `${{ mon: 'ton', ma: 'ta', mes: 'tes' }[who[1] as 'mon']} ${who[2]!.replace('soeur', 'sœur')}` }))
  const whoEn = input.toLowerCase().match(/\bfor my (son|daughter|brother|sister|nephew|niece|cousin|girlfriend|boyfriend|kids?|child(?:ren)?|dad|mom|mum|father|mother|wife|husband|friends?)\b/)
  if (!who && whoEn) say(t('wish.forWho', { who: t('wish.your', { who: whoEn[1]! }) }))

  // Budgets, en dernier : les numéros de modèles sont retirés, et l'usage est connu pour partager un total.
  free = free.replace(RANGE, (_whole, a?: string, b?: string) => ` ${a ?? b}`)
  // « +200 € », « ajoute 300 », « 200 € de moins » : un écart, retiré avant de lire les montants.
  let shift = 0
  const amount = String.raw`(${NUM})(?!\d|\s*(?:go|gb|g\b|to|tb|hz|w\b|watts?|pouces?|"|fps|ips|images?))\s*(k\b)?\s*(?:${UNIT})?`
  const cut = (re: RegExp, read: (m: string[]) => number) => {
    free = free.replace(re, (...m: string[]) => {
      shift += read(m)
      return ' '.repeat(m[0]!.length)
    })
  }
  cut(new RegExp(String.raw`(?<![\w€])(\+|-(?=\d))\s*${amount}`, 'g'), (m) => (m[1] === '-' ? -1 : 1) * toNumber(m[2]!, !!m[3]))
  cut(
    new RegExp(String.raw`\b(ajout|rajout|augment|monte|enlev|retir|baiss|diminu|redui|descend)\w*(?: de| encore)?\s+${amount}`, 'g'),
    (m) => (/^(?:ajout|rajout|augment|monte)/.test(m[1]!) ? 1 : -1) * toNumber(m[2]!, !!m[3]),
  )
  cut(new RegExp(String.raw`\b${amount}\s*(de plus|en plus|supplementaires?|de moins|en moins)`, 'g'), (m) => (m[3]!.includes('moins') ? -1 : 1) * toNumber(m[1]!, !!m[2]))
  let previous = 0
  for (const m of free.matchAll(MONEY)) {
    const [whole, raw, k, unit] = m
    const from = m.index
    const to = from + whole.length
    const after = free.slice(to, to + 34)
    const bare = !k && !unit
    if (bare && NOT_MONEY.test(after)) continue
    const value = Math.min(20000, toNumber(raw!, !!k))
    // « ddr5 6000 », « aio 360 », « écran 27 » : un nombre seul collé à une pièce ou une marque la mesure.
    const head = free.slice(0, from)
    if (bare && (MEASURED.test(head) || (value < 100 && /\b(?:ecran|moniteur)\s*$/.test(head)))) continue
    // « 2k » et « 4K » sans euros parlent de l'écran, pas de l'argent.
    if (k && !unit && [2, 4, 8].includes(value / 1000)) continue
    // Un nombre seul près d'un jeu, c'est des images par seconde.
    if (bare && ([720, 1080, 1440, 2160].includes(value) || (games.length && value <= 500))) continue
    // Les mots de la même proposition, juste avant le montant, disent de quoi on parle.
    const before = free.slice(previous, from).split(/[,;.]|\bet\b|\bplus\b/).at(-1)!
    previous = to
    const item = /\b(?:pc|ordi\w*|config\w*|tour)\b/.test(before)
      ? undefined
      : (GEAR_WORDS.find(([, word]) => new RegExp(`\\b(?:${word})s?\\b`).test(before)) ??
        GEAR_WORDS.find(([c, word]) => c !== 'bureau' && new RegExp(`^\\s*(?:max\\w*\\s*)?(?:pour|sur)\\s+(?:le |la |les |l'|mon |ma |mes |un |une )?(?:${word})`).test(after)))
    if (item && value >= 5) {
      caps[item[0]] = value
      say(t('wish.capIs', { item: GEAR_LESSONS[item[0]].title.toLowerCase(), n: value }))
    } else if (/\b(?:setup|peripheriques?|accessoires?)\b/.test(before) || /^\s*(?:max\w*\s*)?(?:pour|sur)\s+(?:le |la |les |mon |mes )?(?:setup|peripherique|bureau|ecran|accessoire|reste)/.test(after)) {
      prefs.gearBudget = value
      say(t('wish.setupBudget', { n: value }))
    } else if (value >= (bare ? 300 : 100) && prefs.budget === undefined) {
      prefs.budget = value
      say(t('wish.pcBudget', { n: value }))
    }
  }
  // « 1200 € tout compris » : on partage entre le PC et le reste, comme l'écran Besoin.
  if (prefs.budget !== undefined && prefs.gearBudget === undefined && TOTAL.test(text)) {
    const total = prefs.budget
    Object.assign(prefs, splitTotal(total, prefs.usage ?? 'jeux', prefs.resolution ?? '1440p'))
    understood[understood.indexOf(t('wish.pcBudget', { n: total }))] = t('wish.totalSplit', { total, pc: prefs.budget!, setup: prefs.gearBudget! })
  }
  // Sans montant : « moins cher » baisse d'environ 10 %, « monte le budget » monte d'autant. Le setup si on ne parle que de lui.
  const onSetup = (has(String.raw`\b(?:setup|peripheriques?|accessoires?)\b`) || GEAR_WORDS.some(([, w]) => has(String.raw`\b(?:${w})s?\b`))) && !has(PC_TALK)
  const step = (base: number) => (has(CHEAPER) ? -1 : has(PRICIER) ? 1 : 0) * Math.max(50, Math.round((base * 0.1) / 50) * 50)
  if (onSetup && prefs.gearBudget === undefined) {
    const delta = shift + step(now.prefs.gearBudget)
    if (delta) {
      prefs.gearBudget = Math.min(20000, Math.max(0, now.prefs.gearBudget + delta))
      say(t('wish.setupBudget', { n: prefs.gearBudget }))
    }
  }
  if (prefs.budget === undefined) {
    const asked = now.prefs.budget + (onSetup ? 0 : shift + step(now.prefs.budget))
    // « Moins cher » ou « pas plus cher » : le budget demandé passe avant le surcoût des pièces posées.
    const held = !onSetup && (asked < now.prefs.budget || has(SAME_PRICE))
    // Les pièces posées ne doivent pas faire baisser le reste : le budget couvre au moins la config actuelle plus leur surcoût.
    // shortcut: le surcoût ne compte que la pièce posée, pas une alimentation qu'il faudrait grossir ; à affiner si ça déborde souvent.
    const needed = extra > 0 && build && !held ? Math.ceil((build.total + extra) / 50) * 50 : 0
    const value = Math.min(20000, Math.max(300, asked, needed))
    if (asked < 300 && value === now.prefs.budget) miss(t('wish.minBudget'))
    const paidBy = held && extra > 0 ? t('wish.paidBy', { n: costly.length, what: costly.join(t('common.and')) }) : ''
    if (value !== now.prefs.budget) {
      prefs.budget = value
      say(`${t('wish.pcBudget', { n: value })}${paidBy}`)
    } else if (held && has(SAME_PRICE)) say(`${t('wish.pcBudgetKept', { n: value })}${paidBy}`)
  }

  // « Casque » tout seul alors qu'il y est déjà : on le dit plutôt que « rien compris ».
  if (!understood.length && present.length) say(t('wish.alreadyIn', { list: present.join(', ') }))

  return { prefs, caps, understood, missed, parts, game: shown?.id, gear, add, drop, reset }
}

/** Ajoute les marques demandées à celles déjà retenues, au lieu de les effacer. */
export function blend(current: Prefs, wish: Partial<Prefs>): Partial<Prefs> {
  const out = { ...wish }
  if (wish.screen) out.screen = { ...current.screen, ...wish.screen }
  // Une liste vide veut dire « peu importe la marque » : on remet à zéro.
  if ((wish.brands && !Object.keys(wish.brands).length) || (!wish.brands && !wish.avoidBrands)) return out
  const avoid = wish.avoidBrands ?? []
  const fresh = Object.values(wish.brands ?? {}).flat()
  const brands: BrandWish = {}
  for (const [slot, list] of Object.entries({ ...current.brands, ...wish.brands }) as [Slot | 'all', string[]][]) {
    const kept = list.filter((b) => !avoid.includes(b))
    if (kept.length) brands[slot] = kept
  }
  out.brands = brands
  out.avoidBrands = [...new Set([...current.avoidBrands.filter((b) => !fresh.includes(b)), ...avoid])]
  return out
}
