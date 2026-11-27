import { bilingual, t } from '../i18n'
import { PANEL_EN } from '../i18n/content-en'
import { bestOffer, type StoreChoice } from './composer'
import { colorOf, litStyle, plainStyle } from './finish'
import { findGear, gearOf } from './gear'
import { HZ_STEPS, STORES, type Basis, type Category, type Gear, type Prefs, type Ratio, type ScreenWish, type Store } from './model'
import { ownedGearOf } from './owned'

type GearOffer = { store: Store; price: number; basis: Basis }

export interface GearPick {
  item: Gear
  offer: GearOffer
  label: 'Le meilleur choix' | 'Moins cher' | 'Un cran au-dessus' | 'Le moins cher'
  overBudget: boolean
}

export interface GearLine extends GearOffer {
  category: Category
  item: Gear
  /** Déjà à la personne : 0 €, hors liste d'achat. */
  owned?: boolean
}

export interface GearBuild {
  lines: GearLine[]
  total: number
  missing: number
  /** Catégories demandées qu'aucun magasin coché ne vend. */
  unavailable: Category[]
}

/** Poids de chaque catégorie dans le budget : ce qu'on regarde et ce sur quoi on s'assied d'abord. */
const WEIGHT: Record<Category, number> = {
  ecran: 30,
  chaise: 18,
  bureau: 15,
  casque: 9,
  clavier: 9,
  souris: 6,
  micro: 6,
  enceintes: 6,
  webcam: 5,
  bras: 3,
  lampe: 3,
  tapis: 2,
}

export function splitBudget(total: number, categories: Category[]): Partial<Record<Category, number>> {
  const sum = categories.reduce((n, c) => n + WEIGHT[c], 0)
  return Object.fromEntries(categories.map((c) => [c, Math.floor((total * WEIGHT[c]) / sum)]))
}

const SHARP = { '1080p': 0, '1440p': 1, '4k': 2 } as const

/** Le goût compte comme quelques rangs d'avance, jamais plus que la qualité. */
const tasteRank = (g: Gear, prefs: Prefs) => {
  let n = 0
  if (prefs.color !== 'indifferent') n += g.look === prefs.color ? 9 : g.look === 'neutre' ? 4 : 0
  if (prefs.rgb === 'oui' && g.rgb) n += 4
  if (prefs.rgb === 'non' && g.rgb) n -= 4
  // L'écran suit la netteté visée : inutile de payer une carte 4K pour regarder du 1080p.
  if (g.shape.res && (prefs.usage === 'jeux' || prefs.usage === 'stream')) n -= Math.max(0, SHARP[prefs.resolution] - SHARP[g.shape.res]) * 16
  // Une demande précise (marque nommée, taille d'écran, sans fil) pèse plus qu'un goût : la personne l'a écrite.
  if (prefs.brands?.[g.category]?.includes(g.brand)) n += 30
  else if (prefs.brands?.all?.includes(g.brand)) n += 8
  if (prefs.avoidBrands?.includes(g.brand)) n -= 30
  const screen = prefs.screen ?? {}
  if (g.category === 'ecran') {
    if (screen.inches && g.shape.inches === screen.inches) n += 20
    if (screen.oled && g.facts.some((f) => f.includes('OLED'))) n += 20
    if (screen.ultrawide && g.shape.ultrawide) n += 20
    if (screen.curved && g.shape.curved) n += 20
  }
  if (prefs.wireless && g.shape.wireless) n += 20
  // Un micro sur bras se place près de la bouche et libère le bureau : on le préfère quand il rentre dans le budget.
  if (g.category === 'micro' && g.shape.arm) n += 12
  return n + gearLooks(g, prefs)
}

// --- Esthétique (ajout) : prioritaire, le bureau s'accorde au PC. Quelques rangs de plus, jamais au-dessus d'une demande écrite.
function gearLooks(g: Gear, prefs: Prefs): number {
  if (!prefs.aesthetic) return 0
  let n = 0
  const color = colorOf(prefs)
  // Couleur comptée une fois de plus (ou seulement ici si le style l'a fixée).
  if (color !== 'indifferent') n += (g.look === color ? 9 : g.look === 'neutre' ? 4 : 0) * (prefs.color === 'indifferent' ? 2 : 1)
  if (g.rgb && litStyle(prefs)) n += 6
  if (g.rgb && plainStyle(prefs)) n -= 6
  // Premium : une dalle OLED est ce qui se remarque le plus sur un bureau.
  if (prefs.style === 'premium' && g.shape.panel === 'oled') n += 8
  return n
}

// --- Écran précis (ajout) : chaque filtre s'applique s'il laisse au moins un écran, du plus décisif au moins décisif.

export const ratioOf = (g: Gear): Ratio => (!g.shape.ultrawide ? '16:9' : (g.shape.inches ?? 0) >= 45 ? '32:9' : '21:9')

/** Cran de fréquence d'un écran : 260 Hz tombe dans le cran 240, 350 Hz dans le cran 280, 500 Hz dans 360 et plus. */
export const hzStep = (hz: number): number => [...HZ_STEPS].reverse().find((s) => hz >= s) ?? 0

const SCREEN_TESTS: { key: keyof ScreenWish; label: (s: ScreenWish) => string; ok: (g: Gear, price: number, s: ScreenWish) => boolean }[] = [
  { key: 'priceMax', label: (s) => t('screen.under', { n: s.priceMax! }), ok: (_, price, s) => price <= s.priceMax! },
  { key: 'priceMin', label: (s) => t('screen.over', { n: s.priceMin! }), ok: (_, price, s) => price >= s.priceMin! },
  { key: 'hz', label: (s) => (s.hz === 360 ? t('screen.hzPlus') : `${s.hz} Hz`), ok: (g, _, s) => g.shape.hz !== undefined && hzStep(g.shape.hz) === s.hz },
  { key: 'panel', label: (s) => PANEL_LABEL[s.panel!], ok: (g, _, s) => g.shape.panel === s.panel },
  { key: 'ratio', label: (s) => s.ratio!, ok: (g, _, s) => ratioOf(g) === s.ratio },
  { key: 'inches', label: (s) => t('unit.inches', { n: s.inches! }), ok: (g, _, s) => g.shape.inches === s.inches },
  { key: 'ms', label: (s) => t('screen.msMax', { ms: String(s.ms) }), ok: (g, _, s) => g.shape.ms !== undefined && g.shape.ms <= s.ms! },
]

export const PANEL_LABEL: Record<keyof typeof PANEL_EN, string> = bilingual({ ips: 'IPS', va: 'VA', tn: 'TN', oled: 'OLED ou QD-OLED', miniled: 'Mini-LED' }, PANEL_EN)

function screenFilter<T extends { item: Gear; offer: { price: number } }>(list: T[], screen: ScreenWish = {}): T[] {
  let out = list
  for (const t of SCREEN_TESTS) {
    if (!screen[t.key]) continue
    const kept = out.filter((x) => t.ok(x.item, x.offer.price, screen))
    if (kept.length) out = kept
  }
  return out
}

/** Filtres d'écran que cet écran ne respecte pas, en clair : aucun écran vendu ne les cochait tous. */
export function screenMisses(g: Gear, price: number, screen: ScreenWish = {}): string[] {
  return SCREEN_TESTS.filter((t) => screen[t.key] && !t.ok(g, price, screen)).map((t) => t.label(screen))
}

/** Les écrans en vente une fois les filtres posés, pour l'écran et pour lui seul. */
const narrow = <T extends { item: Gear; offer: { price: number } }>(category: Category, list: T[], prefs: Prefs): T[] => (category === 'ecran' ? screenFilter(list, prefs.screen) : list)

function onSale(category: Category, prefs: Prefs, choice: StoreChoice = {}) {
  return gearOf(category).flatMap((item) => {
    const offer = bestOffer(item, prefs.stores, choice[item.id])
    return offer ? [{ item, offer, score: item.rank + tasteRank(item, prefs) }] : []
  })
}

type Sold = ReturnType<typeof onSale>[number]

const top = (list: Sold[]): Sold | undefined =>
  list.reduce<Sold | undefined>((best, x) => {
    if (!best) return x
    if (x.score !== best.score) return x.score > best.score ? x : best
    return x.offer.price < best.offer.price ? x : best
  }, undefined)

const low = (list: Sold[]): Sold | undefined =>
  list.reduce<Sold | undefined>((best, x) => (best && best.offer.price <= x.offer.price ? best : x), undefined)

export function pickGear(category: Category, budget: number, prefs: Prefs, choice: StoreChoice = {}): GearPick[] {
  const sold = narrow(category, onSale(category, prefs, choice), prefs)
  const within = sold.filter((x) => x.offer.price <= budget)
  const best = top(within)
  if (!best) {
    const first = low(sold)
    return first ? [{ item: first.item, offer: first.offer, label: 'Le moins cher', overBudget: true }] : []
  }
  const picks: GearPick[] = [{ item: best.item, offer: best.offer, label: 'Le meilleur choix', overBudget: false }]
  const cheaper = top(sold.filter((x) => x.offer.price <= best.offer.price * 0.72))
  if (cheaper) picks.push({ item: cheaper.item, offer: cheaper.offer, label: 'Moins cher', overBudget: false })
  const above = low(sold.filter((x) => x.offer.price > budget && x.score > best.score))
  if (above) picks.push({ item: above.item, offer: above.offer, label: 'Un cran au-dessus', overBudget: true })
  return picks
}

export interface GearRequest {
  categories: Category[]
  /** Plafond choisi pour une catégorie. */
  caps?: Partial<Record<Category, number>>
  /** Article imposé pour une catégorie. */
  custom?: Partial<Record<Category, string>>
  choice?: StoreChoice
}

/** Part du moins cher partout, puis améliore là où chaque euro apporte le plus. */
export function composeGear(prefs: Prefs, { categories, caps = {}, custom = {}, choice = {} }: GearRequest): GearBuild {
  const unavailable: Category[] = []
  const chosen = new Map<Category, { now: Sold; locked: boolean; options: Sold[] }>()
  // Déjà à toi : rien à acheter, tout le budget va au reste.
  const mine = ownedGearOf(prefs)

  for (const category of categories) {
    if (mine[category]) continue
    const sold = onSale(category, prefs, choice)
    const wanted = custom[category] ? findGear(custom[category]!) : undefined
    const imposed = wanted?.category === category ? sold.find((x) => x.item.id === wanted.id) : undefined
    const cap = caps[category]
    // Un article imposé reste possible ; les filtres d'écran ne trient que ce qu'Établi choisit.
    const kept = narrow(category, sold, prefs)
    const capped = cap === undefined ? kept : kept.filter((x) => x.offer.price <= cap)
    const cheapest = low(kept)
    const options = capped.length || !cheapest ? capped : [cheapest]
    const now = imposed ?? low(options)
    if (!now) unavailable.push(category)
    else chosen.set(category, { now, locked: !!imposed, options })
  }

  const total = () => [...chosen.values()].reduce((n, x) => n + x.now.offer.price, 0)
  const limit = Number.isFinite(prefs.gearBudget) ? prefs.gearBudget : 20000

  // Un article plafonné prend le meilleur sous son plafond si le budget le permet.
  for (;;) {
    let pick: { category: Category; to: Sold; gain: number } | undefined
    const spent = total()
    for (const [category, slot] of chosen) {
      if (slot.locked) continue
      for (const x of slot.options) {
        const delta = x.offer.price - slot.now.offer.price
        const better = x.score - slot.now.score
        if (better <= 0 || spent + delta > limit) continue
        const gain = (better * WEIGHT[category]) / Math.max(delta, 0.5)
        if (!pick || gain > pick.gain) pick = { category, to: x, gain }
      }
    }
    if (!pick) break
    chosen.get(pick.category)!.now = pick.to
  }

  const lines: GearLine[] = categories.flatMap((category) => {
    const own = mine[category]
    if (own) return [{ category, item: own, store: STORES[0], price: 0, basis: 'releve' as const, owned: true }]
    const slot = chosen.get(category)
    return slot ? [{ category, item: slot.now.item, ...slot.now.offer }] : []
  })
  const sum = Math.round(total() * 100) / 100
  return { lines, total: sum, missing: Math.max(0, Math.round((sum - limit) * 100) / 100), unavailable }
}
