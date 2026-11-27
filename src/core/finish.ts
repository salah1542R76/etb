import { bilingual } from '../i18n'
import { STYLE_EN } from '../i18n/content-en'
import type { BuildParts, ColorWish, Item, Offer, Prefs, Store, Style } from './model'

/**
 * Finitions pour le look : rallonges gainées et ventilateurs lumineux. Pas des pièces du PC (rien n'en dépend pour
 * marcher) : proposées seulement quand l'esthétique est prioritaire, et payées sur ce qui reste du budget du PC.
 */
export type FinishKind = 'cables' | 'fans'

export interface Finish extends Item {
  kind: FinishKind
}

// Prix neufs sans relevé du jour, lus le 27/11/2026 : annoncés comme estimations.
export const FINISHES: Finish[] = [
  {
    // 33,18 € chez PcComponentes, relevé non daté. Rallonge 24 broches, deux 8 broches processeur, deux 8 broches carte graphique, 30 cm.
    kind: 'cables',
    id: 'fin-cables',
    brand: 'Phoenix',
    name: 'Kit de rallonges gainées noir et blanc',
    look: 'neutre',
    rgb: false,
    query: 'Phoenix kit rallonges gainées 24 broches',
    why: 'Des câbles gainés bien droits à la place des fils de l’alimentation : la vitre montre un PC rangé.',
    offers: { amazon: { price: 33.18, basis: 'estime' } },
  },
  {
    // 39,95 € chez LDLC (fiche PB00699277), relevé non daté.
    kind: 'fans',
    id: 'fin-fans-noir',
    brand: 'Arctic',
    name: 'P12 Pro A-RGB noir, pack de 3',
    look: 'noir',
    rgb: true,
    query: 'Arctic P12 Pro A-RGB pack 3',
    why: 'Trois ventilateurs lumineux réglés comme le reste du PC, depuis la carte mère.',
    offers: { amazon: { price: 39.95, basis: 'estime' } },
  },
  {
    // 39,95 € chez LDLC, site belge, relevé non daté.
    kind: 'fans',
    id: 'fin-fans-blanc',
    brand: 'Arctic',
    name: 'P12 PWM PST A-RGB 0dB blanc, pack de 3',
    look: 'blanc',
    rgb: true,
    query: 'Arctic P12 PWM PST A-RGB 0dB blanc pack 3',
    why: 'Trois ventilateurs blancs et lumineux, à l’arrêt quand le PC ne chauffe pas.',
    offers: { amazon: { price: 39.95, basis: 'estime' } },
  },
]

/** Couleur que vise un style, quand la personne n'en a pas choisi. */
export const STYLE_COLOR: Record<Style, ColorWish> = { noir: 'noir', blanc: 'blanc', rgb: 'indifferent', sobre: 'indifferent', gaming: 'noir', premium: 'indifferent' }

/** Ce qu'un style règle quand on le choisit : la couleur et les lumières, que la personne peut encore changer ensuite. */
export const STYLE_PREFS: Record<Style, Partial<Pick<Prefs, 'color' | 'rgb'>>> = {
  noir: { color: 'noir', rgb: 'indifferent' },
  blanc: { color: 'blanc', rgb: 'indifferent' },
  rgb: { rgb: 'oui' },
  sobre: { rgb: 'non' },
  gaming: { color: 'noir', rgb: 'oui' },
  premium: { rgb: 'indifferent' },
}

/**
 * Style de départ quand on coche l'esthétique : celui qui va avec la couleur et les lumières déjà choisies.
 * Cocher ne touche jamais à ces choix ; seul un style choisi à la main les règle.
 */
export function startStyle(prefs: Prefs): Style {
  const fits = Object.entries(STYLE_PREFS[prefs.style]).every(([k, v]) => prefs[k as 'color' | 'rgb'] === v)
  if (fits) return prefs.style
  if (prefs.color === 'blanc') return 'blanc'
  if (prefs.rgb === 'oui') return 'rgb'
  if (prefs.color === 'noir') return 'noir'
  if (prefs.rgb === 'non') return 'sobre'
  return prefs.style
}

export const STYLE_LABEL: Record<Style, string> = bilingual({ noir: 'Noir', blanc: 'Blanc', rgb: 'Full RGB', sobre: 'Sobre et minimaliste', gaming: 'Gaming agressif', premium: 'Premium' }, STYLE_EN)

/** Couleur visée : celle choisie, sinon celle du style quand l'esthétique est prioritaire. */
export const colorOf = (prefs: Prefs): ColorWish => (prefs.color !== 'indifferent' || !prefs.aesthetic ? prefs.color : STYLE_COLOR[prefs.style])

/** Le style veut de la lumière : Full RGB, gaming, ou lumières demandées. Jamais si on les a refusées. */
export const litStyle = (prefs: Prefs): boolean => prefs.rgb !== 'non' && (prefs.rgb === 'oui' || prefs.style === 'rgb' || prefs.style === 'gaming')
/** Le style refuse les lumières : sobre, ou lumières refusées. */
export const plainStyle = (prefs: Prefs): boolean => prefs.rgb === 'non' || (prefs.style === 'sobre' && prefs.rgb !== 'oui')

const offerIn = (item: Item, stores: Store[]): (Offer & { store: Store }) | undefined =>
  stores.flatMap((store) => (item.offers[store] ? [{ store, ...item.offers[store]! }] : [])).sort((a, b) => a.price - b.price)[0]

/** Finitions voulues, dans l'ordre où on les paie : les câbles d'abord (ils servent à tous les styles), puis la lumière. */
function wanted(prefs: Prefs): FinishKind[] {
  if (!prefs.aesthetic) return []
  return litStyle(prefs) || (prefs.style === 'premium' && !plainStyle(prefs)) ? ['cables', 'fans'] : ['cables']
}

/** Au plus 8 % du budget du PC : au-delà, la puissance passe avant les finitions. */
const SHARE = 0.08

/** Ce qu'on garde de côté pour les finitions avant de choisir les pièces. Zéro sans esthétique : rien ne change alors. */
export function finishReserve(prefs: Prefs): number {
  let total = 0
  for (const kind of wanted(prefs)) {
    const prices = FINISHES.filter((f) => f.kind === kind).flatMap((f) => offerIn(f, prefs.stores)?.price ?? [])
    if (!prices.length) continue
    const next = total + Math.min(...prices)
    if (next > prefs.budget * SHARE) break
    total = next
  }
  return total
}

export interface FinishLine {
  item: Finish
  store: Store
  price: number
  basis: Offer['basis']
}

/**
 * Finitions qui tiennent dans ce qui reste du budget. Les ventilateurs seulement quand le boîtier en fournit moins
 * de trois ou sans lumière, de la couleur du boîtier.
 */
export function pickFinish(parts: BuildParts, prefs: Prefs, leftover: number): FinishLine[] {
  const out: FinishLine[] = []
  let left = leftover
  for (const kind of wanted(prefs)) {
    if (kind === 'fans' && parts.case.fans >= 3 && parts.case.rgb) continue
    const look = parts.case.look === 'blanc' ? 'blanc' : 'noir'
    const options = FINISHES.filter((f) => f.kind === kind && (kind !== 'fans' || f.look === look))
    const best = options.flatMap((item) => {
      const offer = offerIn(item, prefs.stores)
      return offer ? [{ item, ...offer }] : []
    })[0]
    if (!best || best.price > left) continue
    left -= best.price
    out.push({ item: best.item, store: best.store, price: best.price, basis: best.basis })
  }
  return out
}
