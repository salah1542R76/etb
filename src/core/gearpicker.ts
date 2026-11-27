import { bestOffer, type StoreChoice } from './composer'
import { findGear, gearOf } from './gear'
import { STORES, type Basis, type Category, type Gear, type Prefs, type Store } from './model'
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
  return n
}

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
  const sold = onSale(category, prefs, choice)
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
    const capped = cap === undefined ? sold : sold.filter((x) => x.offer.price <= cap)
    const cheapest = low(sold)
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
