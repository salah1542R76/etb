import type { Board, BuildParts, Cpu, Gpu, Kind } from './model'

export type IssueCode =
  | 'socket'
  | 'ram'
  | 'size'
  | 'gpuLength'
  | 'watts'
  | 'coolerHeight'
  | 'radiator'
  | 'cooling'
  | 'stockCooler'
  | 'display'
  | 'vrm'

export interface Issue {
  code: IssueCode
  /** Les pièces en conflit. */
  kinds: [Kind, Kind]
  message: string
}

/**
 * Puissance conseillée : les pics de la carte graphique comptent plus que ceux du processeur, plus 100 W pour le reste.
 * Calée sur les alimentations conseillées par Nvidia et AMD : RTX 5080 et 7800X3D 850 W, RTX 5070 Ti 750 W, RTX 5090 1000 W.
 */
export const neededWatts = (cpu: Cpu, gpu: Gpu): number => {
  const gpuPeak = Math.min(gpu.watts, 400) * 1.6 + Math.max(0, gpu.watts - 400)
  return Math.ceil((cpu.watts * 1.3 + gpuPeak + 100) / 50) * 50
}

/** Une carte mère d'entrée de gamme chauffe et bride un processeur gourmand. */
export const weakVrm = (cpu: Cpu, board: Board): boolean => cpu.watts >= 120 && board.tier < 2

export function issues(p: BuildParts): Issue[] {
  const out: Issue[] = []
  const add = (code: IssueCode, kinds: [Kind, Kind], message: string) => out.push({ code, kinds, message })

  if (p.cpu.socket !== p.board.socket)
    add('socket', ['cpu', 'board'], `Le processeur se branche en ${p.cpu.socket}, la carte mère attend du ${p.board.socket}.`)
  if (p.ram.type !== p.board.ram)
    add('ram', ['board', 'ram'], `La carte mère accepte la ${p.board.ram}, la mémoire choisie est de la ${p.ram.type}.`)
  if (!p.case.fits.includes(p.board.size))
    add('size', ['board', 'case'], `Le boîtier est trop petit pour une carte mère ${p.board.size}.`)
  if (p.gpu.length > p.case.gpuMax)
    add('gpuLength', ['gpu', 'case'], `La carte graphique mesure ${p.gpu.length} mm, le boîtier en accepte ${p.case.gpuMax}.`)
  const watts = neededWatts(p.cpu, p.gpu)
  if (p.psu.watts < watts) add('watts', ['gpu', 'psu'], `Il faut une alimentation d’au moins ${watts} W, celle-ci en donne ${p.psu.watts}.`)
  if (p.cooler.rad === 0 && p.cooler.height > p.case.coolerMax)
    add('coolerHeight', ['case', 'cooler'], `Le refroidisseur mesure ${p.cooler.height} mm, le boîtier en accepte ${p.case.coolerMax}.`)
  if (p.cooler.rad > p.case.radMax)
    add('radiator', ['case', 'cooler'], `Le radiateur fait ${p.cooler.rad} mm, le boîtier en accepte ${p.case.radMax}.`)
  if (p.cooler.type === 'fourni') {
    if (!p.cpu.boxedCooler) add('stockCooler', ['cpu', 'cooler'], 'Ce processeur est vendu sans refroidisseur : il faut en ajouter un.')
  } else if (p.cooler.tdp < p.cpu.watts * 1.2) {
    add('cooling', ['cpu', 'cooler'], `Le refroidissement est trop léger pour un processeur de ${p.cpu.watts} W.`)
  }
  if (weakVrm(p.cpu, p.board))
    add('vrm', ['cpu', 'board'], `Cette carte mère d’entrée de gamme alimente mal un processeur de ${p.cpu.watts} W.`)
  if (p.gpu.vendor === 'integre' && !p.cpu.igpu)
    add('display', ['cpu', 'gpu'], 'Sans carte graphique, il faut un processeur qui affiche l’image lui-même.')
  return out
}
