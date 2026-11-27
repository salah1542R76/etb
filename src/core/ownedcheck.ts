import { lang, t } from '../i18n'
import { issues, neededWatts, type Issue } from './compat'
import { LESSONS } from './lessons'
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
    // En anglais, pas de genre : « your » ou « the ».
    const out = lang() === 'en' ? `${mine[k] ? 'your' : 'the'} ${LESSONS[k].title.toLowerCase()}` : `${det}${noun}`
    return cap ? out[0]!.toUpperCase() + out.slice(1) : out
  }
  const gpu = mine.gpu ? t('owncheck.yourGpu', { chip: p.gpu.chip }) : t('owncheck.theGpu')
  const supposed = (k: Kind) => (mine[k] && isGeneric(mine[k].id) ? t('owncheck.supposed') : '')
  return issues(p)
    .filter((i) => deps(i).some((k) => mine[k]))
    .map((i) => {
      switch (i.code) {
        case 'socket':
          return t('owncheck.socket', { cpu: the('cpu', true), cpuSocket: p.cpu.socket, board: the('board'), boardSocket: p.board.socket })
        case 'ram':
          return t('owncheck.ram', { board: the('board', true), boardRam: p.board.ram, ram: the('ram'), ramType: p.ram.type })
        case 'size':
          return t('owncheck.size', { case: the('case', true), whose: t(mine.board ? 'owncheck.boardYour' : 'owncheck.boardA'), size: p.board.size, supposed: supposed('case') })
        case 'gpuLength':
          return t('owncheck.gpuLength', { gpu: `${gpu[0]!.toUpperCase()}${gpu.slice(1)}`, len: p.gpu.length, s1: supposed('gpu'), case: the('case'), max: p.case.gpuMax, s2: supposed('case') })
        case 'watts': {
          const need = neededWatts(p.cpu, p.gpu)
          return mine.psu
            ? t('owncheck.wattsMine', { watts: p.psu.watts, gpu, need })
            : t('owncheck.watts', { need, gpu })
        }
        case 'coolerHeight':
          return t('owncheck.coolerHeight', { cooler: the('cooler', true), h: p.cooler.height, s1: supposed('cooler'), case: the('case'), max: p.case.coolerMax, s2: supposed('case') })
        case 'radiator':
          return t('owncheck.radiator', { rad: p.cooler.rad, case: the('case'), max: p.case.radMax, s2: supposed('case') })
        case 'cooling':
          return t('owncheck.cooling', { cooler: the('cooler', true), w: p.cpu.watts })
        case 'stockCooler':
          return t('owncheck.stockCooler', { cpu: the('cpu', true) })
        case 'vrm':
          return t('owncheck.vrm', { board: the('board', true), w: p.cpu.watts })
        case 'display':
          return t('owncheck.display', { cpu: the('cpu', true) })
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
    const more = t('owncheck.more', { gain })
    switch (kind) {
      case 'psu':
        return [t('owncheck.limitPsu', { watts: base.parts.psu.watts, need: neededWatts(alt.parts.cpu, alt.parts.gpu), more })]
      case 'case':
        return [t('owncheck.limitCase', { max: base.parts.case.gpuMax, more })]
      case 'cooler':
        return [t('owncheck.limitCooler', { more })]
    }
  })
}
