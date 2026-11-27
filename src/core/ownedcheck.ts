import { issues, neededWatts, type Issue } from './compat'
import { compose } from './composer'
import type { Build, Kind, Prefs } from './model'
import { isGeneric, ownedParts } from './owned'

/** Ce qu'on dit d'une pièce selon qu'elle est à toi ou proposée. */
const NOUN: Record<Kind, [string, 'm' | 'f']> = {
  cpu: ['processeur', 'm'],
  cooler: ['refroidissement', 'm'],
  board: ['carte mère', 'f'],
  ram: ['mémoire', 'f'],
  gpu: ['carte graphique', 'f'],
  ssd: ['SSD', 'm'],
  psu: ['alimentation', 'f'],
  case: ['boîtier', 'm'],
}

const deps = (i: Issue): Kind[] => (i.code === 'watts' ? [...i.kinds, 'cpu'] : i.kinds)

/** Un conflit qui touche au moins une pièce à toi, dit avec « ton » et « ta », et ce qu'il faut faire. */
export function ownedIssues(build: Build, prefs: Prefs): string[] {
  const mine = ownedParts(prefs)
  const p = build.parts
  // Une pièce proposée par Établi n'est jamais nommée ici : elle peut être encore masquée par le paiement.
  const the = (k: Kind, cap = false) => {
    const [noun, g] = NOUN[k]
    const vowel = /^[aeiouéè]/i.test(noun)
    const det = mine[k] ? (g === 'f' && !vowel ? 'ta ' : 'ton ') : vowel ? 'l’' : g === 'f' ? 'la ' : 'le '
    const out = `${det}${noun}`
    return cap ? out[0]!.toUpperCase() + out.slice(1) : out
  }
  const gpu = mine.gpu ? `ta ${p.gpu.chip}` : 'la carte graphique'
  const supposed = (k: Kind) => (mine[k] && isGeneric(mine[k].id) ? ' (valeur supposée, vérifie sa fiche)' : '')
  return issues(p)
    .filter((i) => deps(i).some((k) => mine[k]))
    .map((i) => {
      switch (i.code) {
        case 'socket':
          return `${the('cpu', true)} se branche en ${p.cpu.socket}, ${the('board')} attend du ${p.board.socket} : il faut en changer un des deux.`
        case 'ram':
          return `${the('board', true)} accepte la ${p.board.ram}, ${the('ram')} est de la ${p.ram.type} : il faut en changer une des deux.`
        case 'size':
          return `${the('case', true)} est trop petit pour ${mine.board ? 'ta' : 'une'} carte mère ${p.board.size}${supposed('case')} : prévois un boîtier ATX ou une carte mère micro-ATX.`
        case 'gpuLength':
          return `${gpu[0]!.toUpperCase()}${gpu.slice(1)} mesure ${p.gpu.length} mm${supposed('gpu')}, ${the('case')} en accepte ${p.case.gpuMax}${supposed('case')} : vérifie, sinon il faut un boîtier plus grand.`
        case 'watts': {
          const need = neededWatts(p.cpu, p.gpu)
          return mine.psu
            ? `Ton alimentation de ${p.psu.watts} W est juste pour ${gpu} : prévois ${need} W.`
            : `Il faut une alimentation d’au moins ${need} W pour ${gpu}.`
        }
        case 'coolerHeight':
          return `${the('cooler', true)} mesure ${p.cooler.height} mm${supposed('cooler')}, ${the('case')} en accepte ${p.case.coolerMax}${supposed('case')} : vérifie, sinon prends un ventirad plus bas.`
        case 'radiator':
          return `Le radiateur fait ${p.cooler.rad} mm, ${the('case')} en accepte ${p.case.radMax}${supposed('case')} : vérifie la fiche, sinon prends un radiateur plus petit.`
        case 'cooling':
          return `${the('cooler', true)} est trop léger pour un processeur de ${p.cpu.watts} W : prévois un ventirad double tour ou un watercooling.`
        case 'stockCooler':
          return `${the('cpu', true)} est vendu sans refroidisseur : il faut en ajouter un.`
        case 'vrm':
          return `${the('board', true)} alimente mal un processeur de ${p.cpu.watts} W : il risque de ralentir en charge.`
        case 'display':
          return `${the('cpu', true)} n’affiche pas l’image lui-même : il faut une carte graphique.`
      }
    })
}

/** Pièces à soi qui peuvent brider le reste : on compare avec la même config sans elles. */
const LIMITS = ['psu', 'case', 'cooler'] as const

/**
 * Ce que coûte de garder une pièce : si la remplacer donnait nettement plus de puissance au même budget, on le dit.
 * Recompose une config par pièce testée : appelé hors du rendu.
 */
export function ownedLimits(prefs: Prefs): string[] {
  const mine = ownedParts(prefs)
  if (prefs.usage === 'bureau' || !LIMITS.some((k) => mine[k])) return []
  const base = compose(prefs)
  if (base.missing > 0) return []
  return LIMITS.flatMap((kind) => {
    const own = mine[kind]
    if (!own) return []
    const owned = { ...prefs.owned }
    delete owned[kind]
    const alt = compose({ ...prefs, owned })
    const gain = Math.round((alt.power / base.power - 1) * 100)
    if (alt.missing > 0 || gain < 8 || alt.parts[kind].id === own.id) return []
    const more = `le même budget donnerait environ ${gain} % de puissance en plus (estimation d’Établi).`
    switch (kind) {
      case 'psu':
        return [`Ton alimentation de ${base.parts.psu.watts} W bride ta config : avec une alimentation d’au moins ${neededWatts(alt.parts.cpu, alt.parts.gpu)} W, ${more}`]
      case 'case':
        return [`Ton boîtier limite la carte graphique à ${base.parts.case.gpuMax} mm : avec un boîtier plus grand, ${more}`]
      case 'cooler':
        return [`Ton refroidissement limite le choix du processeur : avec un refroidissement plus fort, ${more}`]
    }
  })
}
