import { GEAR_LESSONS } from './lessons'
import { STORES, type Category, type Prefs, type Store } from './model'
import { STORE_INFO } from './stores'

export interface Wishes {
  prefs: Partial<Prefs>
  /** Plafond demandé pour un accessoire précis. */
  caps: Partial<Record<Category, number>>
  /** Ce qui a été compris, à montrer à la personne. */
  understood: string[]
}

const clean = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[’‘]/g, "'")

const NO = "(?:sans|pas (?:de |d'|du |besoin (?:de |du |d')?)?|aucun |ni )\\s*"

const AMOUNT = String.raw`(\d{1,2}[ .]\d{3}|\d{2,5}|\d{1,2}(?:[,.]\d+)?\s*k)\s*(?:€|euros?|eur\b|balles?|boules?)`
const AMOUNT_K = String.raw`(\d{1,2}(?:[,.]\d+)?\s*k)\b`

function toNumber(raw: string): number {
  const s = raw.trim()
  if (s.endsWith('k')) return Math.round(parseFloat(s.replace('k', '').replace(',', '.')) * 1000)
  return parseInt(s.replace(/[ .]/g, ''), 10)
}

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

/** Comprend les phrases simples sans appeler Claude. */
export function parseWishes(input: string): Wishes {
  const text = clean(input)
  const prefs: Partial<Prefs> = {}
  const caps: Wishes['caps'] = {}
  const understood: string[] = []
  const has = (pattern: string) => new RegExp(pattern).test(text)
  const refuses = (word: string) => has(`${NO}(?:${word})`)

  // Budgets
  const amounts = [...text.matchAll(new RegExp(`${AMOUNT}|${AMOUNT_K}`, 'g'))]
    // « 2k » et « 4K » sans euros parlent de l'écran, pas de l'argent.
    .filter((m) => m[1] !== undefined || !/^[248]\s*k$/.test(m[2]!))
    .map((m) => ({ value: Math.min(20000, toNumber((m[1] ?? m[2])!)), from: m.index, to: m.index + m[0].length }))
  let previous = 0
  for (const { value, from, to } of amounts) {
    // Les mots de la même proposition, juste avant le montant, disent de quoi on parle.
    const before = text.slice(previous, from).split(/[,;.]|\bet\b|\bplus\b/).at(-1)!
    const after = text.slice(to, to + 34)
    previous = to
    const item = /\b(?:pc|ordi\w*|config\w*|tour)\b/.test(before) ? undefined : GEAR_WORDS.find(([, word]) => new RegExp(`\\b(?:${word})s?\\b`).test(before))
    if (item && value >= 5) {
      caps[item[0]] = value
      understood.push(`${GEAR_LESSONS[item[0]].title.toLowerCase()} ${value} € au plus`)
    } else if (/\b(?:setup|peripheriques?|accessoires?)\b/.test(before) || /^\s*(?:max\w*\s*)?(?:pour|sur)\s+(?:le |la |les |mon |mes )?(?:setup|peripherique|bureau|ecran|accessoire|reste)/.test(after)) {
      prefs.gearBudget = value
      understood.push(`setup ${value} €`)
    } else if (value >= 100 && prefs.budget === undefined) {
      prefs.budget = value
      understood.push(`PC ${value} €`)
    }
  }

  // Couleur
  if (has('\\bblanc(?:he|s|hes)?\\b|\\bwhite\\b|\\bclair\\b') && !refuses('blanc')) {
    prefs.color = 'blanc'
    understood.push('blanc')
  } else if (has('\\bnoir(?:e|s|es)?\\b|\\bblack\\b|\\bsombre\\b') && !refuses('noir')) {
    prefs.color = 'noir'
    understood.push('noir')
  }

  // Processeur d'abord, pour que « processeur intel » ne passe pas pour une carte graphique.
  const cpuWord = text.match(/(?:processeur|cpu|puce)\s+(?:de chez |chez )?(amd|intel|ryzen)/)
  if (cpuWord || has('\\bryzen\\b|\\bcore (?:i\\d|ultra)')) {
    const amd = cpuWord ? cpuWord[1] !== 'intel' : has('\\bryzen\\b')
    prefs.cpuBrand = amd ? 'amd' : 'intel'
    understood.push(amd ? 'processeur AMD' : 'processeur Intel')
  }
  const rest = text.replace(/(?:processeur|cpu|puce)\s+(?:de chez |chez )?(?:amd|intel|ryzen)/g, ' ')
  const inRest = (p: string) => new RegExp(p).test(rest)
  if (inRest('\\bnvidia\\b|geforce|\\brtx\\b|\\bgtx\\b') && !refuses('nvidia')) {
    prefs.gpuBrand = 'nvidia'
    understood.push('carte Nvidia')
  } else if (inRest('radeon|\\brx ?\\d{4}|(?:carte graphique|gpu|carte) (?:de chez |chez )?amd|\\bamd\\b') && !refuses('amd')) {
    prefs.gpuBrand = 'amd'
    understood.push('carte AMD')
  } else if (inRest('\\bintel arc\\b|(?:carte graphique|gpu) intel')) {
    prefs.gpuBrand = 'intel'
    understood.push('carte Intel')
  }

  // Usage
  const usage: [Prefs['usage'], string, string][] = [
    ['esport', 'e-?sport|competitif|counter-?strike|\bcs2?\b', 'esport'],
    ['stream', 'stream|twitch|diffus', 'stream'],
    ['creation', 'montage|premiere pro|adobe premiere|sur premiere|davinci|after effects|blender|photoshop|rendu|creation|\\b3d\\b|graphis', 'création'],
    ['ia', "\\bia\\b|intelligence artificielle|\\bllm\\b|stable diffusion|machine learning", 'IA'],
    ['bureau', 'bureautique|\\bword\\b|\\bexcel\\b|internet|etudes|mails?\\b|travail', 'bureautique'],
    ['jeux', '\\bjou|\\bjeu|gam(?:er|ing)|fortnite|valorant|warzone|minecraft|\\bgta\\b|\\bfps\\b', 'jeux'],
  ]
  const foundUsage = usage.find(([, pattern]) => has(pattern))
  if (foundUsage) {
    prefs.usage = foundUsage[0]
    understood.push(foundUsage[2])
  }

  // Définition
  if (has('\\b4k\\b|2160p')) prefs.resolution = '4k'
  else if (has('1440p|\\b2k\\b|\\bqhd\\b')) prefs.resolution = '1440p'
  else if (has('1080p|full ?hd')) prefs.resolution = '1080p'
  if (prefs.resolution) understood.push(prefs.resolution)

  // Mémoire et stockage
  const ram = text.match(/(16|32|64)\s*(?:go|gb|g)\b(?:\s+(?:de |d')?(?:ram|memoire|ddr\d))?/)
  if (ram && (/(?:ram|memoire|ddr\d)/.test(text) || prefs.minRam)) {
    prefs.minRam = Number(ram[1]) as Prefs['minRam']
    understood.push(`${ram[1]} Go de mémoire`)
  }
  const disk = text.match(/\b([12])\s*(?:to|tb|tera)\b/)
  if (disk) {
    prefs.minStorage = disk[1] === '2' ? 2000 : 1000
    understood.push(`${disk[1]} To de stockage`)
  }

  // Options
  if (has('silenc|discret|pas de bruit|sans bruit|calme')) {
    prefs.quiet = true
    understood.push('silencieux')
  }
  if (has('compact|\\bpetit(?:e)? (?:pc|boitier|tour|format)|\\bmini[- ]?(?:pc|itx|tour)\\b|micro ?atx')) {
    prefs.compact = true
    understood.push('compact')
  }
  if (has('wi-?fi')) {
    prefs.wifi = !refuses('(?:le )?wi-?fi')
    understood.push(prefs.wifi ? 'wifi' : 'sans wifi')
  }
  if (has('\\brgb\\b|\\bled\\b|lumi(?:ere|neux)|neon')) {
    prefs.rgb = refuses('(?:le |la |les )?(?:rgb|led|lumi\\w+)') ? 'non' : 'oui'
    understood.push(prefs.rgb === 'oui' ? 'lumières' : 'sans lumières')
  }

  // Magasins
  const names: Record<Store, string> = { amazon: 'amazon', leboncoin: '(?:le ?bon ?coin|lbc)', aliexpress: '(?:ali ?express|ali\\b)' }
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
    understood.push(stores.length === 3 ? 'les trois magasins' : stores.map((s) => STORE_INFO[s].label).join(' et '))
  }

  return { prefs, caps, understood }
}
