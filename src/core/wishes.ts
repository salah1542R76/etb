import { splitTotal } from './budget'
import { GAMES } from './games'
import { GEAR } from './gear'
import { GEAR_LESSONS, LESSONS } from './lessons'
import { STORES, type BrandWish, type Category, type Kind, type Prefs, type ScreenWish, type Store } from './model'
import { PARTS, findPart } from './parts'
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
}

type Slot = Kind | Category

/** Fautes de frappe et argot courants, ramenés au mot que la suite comprend. */
const FIXES: [RegExp, string][] = [
  [/\b(?:blan|blnc|blanck|whit)\b/g, 'blanc'],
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

const clean = (text: string) =>
  FIXES.reduce(
    (s, [from, to]) => s.replace(from, to),
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/[’‘`]/g, "'"),
  )

/** Ce qui précède un mot refusé : « sans », « pas de », « sauf », « évite »… */
const NO = String.raw`(?:\bsans|\bpas(?: de| d'| du| des| besoin(?: de| du| d')?)?|\baucune?|\bni|\bsauf|\bhors|\bautre que|\bevit\w*|\bjamais|\bsurtout pas(?: de| d')?)\s*`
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

/** Comprend les phrases courantes sans appeler Claude : marques, modèles, jeux, budgets, goûts. */
export function parseWishes(input: string): Wishes {
  const text = clean(input)
  const prefs: Partial<Prefs> = {}
  const caps: Wishes['caps'] = {}
  const understood: string[] = []
  const missed: string[] = []
  const parts: string[] = []
  const has = (pattern: string) => new RegExp(pattern).test(text)
  const refuses = (word: string) => has(`${NO}${ARTICLE}(?:${word})`)
  const say = (what: string) => void (understood.includes(what) || understood.push(what))
  const miss = (what: string) => void (missed.includes(what) || missed.push(what))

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
    if (m.unknown) miss(`${m.unknown} (pas au catalogue)`)
    else if (m.chip && !prefs.gpuChip) {
      prefs.gpuChip = m.chip.chip
      prefs.gpuBrand = m.chip.vendor
      say(m.chip.chip)
    } else if (m.cpu && !parts.length) {
      const cpu = findPart(m.cpu.id)!
      parts.push(cpu.id)
      if (cpu.kind === 'cpu') prefs.cpuBrand = cpu.vendor
      say(m.cpu.asked ? `${cpu.name} (le plus proche du ${m.cpu.asked})` : cpu.name)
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
  if (prefs.cpuBrand && prefs.cpuBrand !== 'indifferent' && !parts.length) say(`processeur ${BRAND_NAME[prefs.cpuBrand]}`)
  if (prefs.gpuBrand && prefs.gpuBrand !== 'indifferent' && !prefs.gpuChip) say(`carte ${BRAND_NAME[prefs.gpuBrand]}`)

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
        say(`sans ${brand}`)
        continue
      }
      if (!near) {
        want(brands, 'all', brand)
        say(brand)
      } else if (CARRIES.get(brand)!.has(near.slot)) {
        want(brands, near.slot, brand)
        say(`${slotLabel(near.slot)} ${brand}`)
      } else miss(`${slotLabel(near.slot)} ${brand} (pas au catalogue)`)
    }
  }
  for (const [brand, re] of ABSENT) if (has(String.raw`\b(?:${re})\b`)) miss(`${brand} (pas au catalogue)`)
  if (has(String.raw`peu importe (?:la |les )?marques?|n'importe quelle marque|toutes (?:les )?marques|oublie (?:les |la )?marques?|marques? indifferentes?`)) {
    Object.assign(prefs, { brands: {}, avoidBrands: [], gpuChip: '', gpuBrand: 'indifferent', cpuBrand: 'indifferent' })
    say('marques indifférentes')
  } else {
    if (Object.keys(brands).length) prefs.brands = brands
    if (avoid.length) prefs.avoidBrands = avoid
  }

  // Couleur
  const white = String.raw`blanc(?:he|s|hes)?\b|\bwhite\b|\bclair\b`
  const black = String.raw`noir(?:e|s|es)?\b|\bblack\b(?! ops)|\bsombre\b`
  if (has(`\\b(?:${white})`) && !refuses(white)) {
    prefs.color = 'blanc'
    say('blanc')
  } else if (has(`\\b(?:${black})`) && !refuses(black)) {
    prefs.color = 'noir'
    say('noir')
  } else if (refuses(white)) {
    prefs.color = 'noir'
    say('pas blanc, donc noir')
  } else if (refuses(black)) {
    prefs.color = 'blanc'
    say('pas noir, donc blanc')
  }
  for (const m of text.matchAll(/\b(rose|pink|rouge|bleue?|verte?|violette?|jaune|orange|grise?|argentee?|doree?)s?\b/g)) miss(`${m[1]} (seulement noir ou blanc)`)

  // Jeux
  const games = GAME_WORDS.filter(([, w]) => has(w)).map(([id]) => GAMES.find((g) => g.id === id)!)
  for (const g of games) {
    if (g.pc) say(g.name)
    else miss(`${g.name} (pas sorti sur PC)`)
  }
  const shown = games.find((g) => g.pc && g.anchors.length > 0)

  // Usage
  const usage: [Prefs['usage'], string, string][] = [
    ['esport', String.raw`e-?sport|competiti\w*|\bcompet\w*|\bcs2\b|\branked\b|tryhard`, 'esport'],
    ['stream', 'stream|twitch|diffus', 'stream'],
    ['creation', String.raw`montage|premiere pro|adobe premiere|sur premiere|davinci|after effects|blender|photoshop|rendu|creation|\b3d\b|graphis`, 'création'],
    ['ia', String.raw`\bia\b|intelligence artificielle|\bllm\b|stable diffusion|machine learning`, 'IA'],
    ['bureau', String.raw`bureautique|\bword\b|\bexcel\b|internet|etudes|mails?\b|travail`, 'bureautique'],
    ['jeux', String.raw`\bjou|\bjeu|gam(?:er|ing)|\bfps\b`, 'jeux'],
  ]
  const foundUsage = usage.find(([, pattern]) => has(pattern))
  if (foundUsage) prefs.usage = foundUsage[0]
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
    say(`${target} images/s`)
  }
  if (target && /hz/.test(fps![0])) miss(`écran ${target} Hz (pas de tri par fréquence)`)
  else if (target >= 30 && target < 200) miss(`${target} images/s (regarde le tableau des jeux sous la config)`)
  if (prefs.usage) say(usage.find(([u]) => u === prefs.usage)![2])
  if (prefs.resolution) say(prefs.resolution)

  // Écran
  const screen: ScreenWish = {}
  const inches = text.match(/\b(\d{2})(?:[.,]\d)?\s*(?:pouces?|"|''|po\b|inch)/)
  if (inches) {
    const n = Number(inches[1])
    if (GEAR.some((g) => g.category === 'ecran' && g.shape.inches === n)) {
      screen.inches = n
      say(`écran ${n} pouces`)
    } else miss(`écran ${n} pouces (pas au catalogue)`)
  }
  if (has(String.raw`\b(?:qd-?)?oled\b`)) {
    screen.oled = true
    say('écran OLED')
  }
  if (has(String.raw`ultra ?wide|ultra ?large|tres large|21[:/]9`)) {
    screen.ultrawide = true
    say('écran très large')
  }
  if (has(String.raw`incurve|curved|\bcourbe`)) {
    screen.curved = true
    say('écran incurvé')
  }
  if (Object.keys(screen).length) prefs.screen = screen
  if (has(String.raw`sans fil|wireless`)) {
    prefs.wireless = true
    say('sans fil')
  }

  // Mémoire et stockage
  const ram = text.match(/(16|32|64)\s*(?:go|gb|g|giga)\b(?:\s+(?:de |d')?(?:ram|memoire|ddr\d))?/)
  if (ram && /(?:ram|memoire|ddr\d)/.test(text)) {
    prefs.minRam = Number(ram[1]) as Prefs['minRam']
    say(`${ram[1]} Go de mémoire`)
  }
  const disk = text.match(/\b([12])\s*(?:to|tb|tera)\b|\b([12])000\s*(?:go|gb)\b/)
  if (disk) {
    const n = disk[1] ?? disk[2]
    prefs.minStorage = n === '2' ? 2000 : 1000
    say(`${n} To de stockage`)
  }

  // Options
  if (has(String.raw`silenc|discret|pas de bruit|sans bruit|calme|peu bruyant|pas (?:trop )?bruyant`)) {
    prefs.quiet = true
    say('silencieux')
  }
  if (has(String.raw`compact|\bpetit(?:e)? (?:pc|boitier|tour|format)|\bmini[- ]?(?:pc|itx|tour)\b|micro ?atx|\bitx\b|format reduit|peu encombrant`)) {
    prefs.compact = true
    say('compact')
  }
  if (has('wifi|bluetooth')) {
    prefs.wifi = !refuses('wifi')
    say(prefs.wifi ? 'wifi' : 'sans wifi')
  }
  if (has(String.raw`\b(?:a?rgb|leds?)\b|lumi(?:ere|neux|neuse)s?|neon|\bsobre\b`)) {
    prefs.rgb = refuses(String.raw`(?:a?rgb|leds?|lumi\w+)`) || has(String.raw`\bsobre\b`) ? 'non' : 'oui'
    say(prefs.rgb === 'oui' ? 'lumières' : 'sans lumières')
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
    say(stores.length === 3 ? 'les trois magasins' : stores.map((s) => STORE_INFO[s].label).join(' et '))
  }

  // Budgets, en dernier : les numéros de modèles sont retirés, et l'usage est connu pour partager un total.
  free = free.replace(RANGE, (_whole, a?: string, b?: string) => ` ${a ?? b}`)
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
      say(`${GEAR_LESSONS[item[0]].title.toLowerCase()} ${value} € au plus`)
    } else if (/\b(?:setup|peripheriques?|accessoires?)\b/.test(before) || /^\s*(?:max\w*\s*)?(?:pour|sur)\s+(?:le |la |les |mon |mes )?(?:setup|peripherique|bureau|ecran|accessoire|reste)/.test(after)) {
      prefs.gearBudget = value
      say(`setup ${value} €`)
    } else if (value >= (bare ? 300 : 100) && prefs.budget === undefined) {
      prefs.budget = value
      say(`PC ${value} €`)
    }
  }
  // « 1200 € tout compris » : on partage entre le PC et le reste, comme l'écran Besoin.
  if (prefs.budget !== undefined && prefs.gearBudget === undefined && TOTAL.test(text)) {
    const total = prefs.budget
    Object.assign(prefs, splitTotal(total, prefs.usage ?? 'jeux', prefs.resolution ?? '1440p'))
    understood[understood.indexOf(`PC ${total} €`)] = `${total} € en tout : PC ${prefs.budget} €, setup ${prefs.gearBudget} €`
  }

  return { prefs, caps, understood, missed, parts, game: shown?.id }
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
