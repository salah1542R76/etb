import { t } from '../i18n'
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
    add('socket', ['cpu', 'board'], t('issue.socket', { cpu: p.cpu.socket, board: p.board.socket }))
  if (p.ram.type !== p.board.ram)
    add('ram', ['board', 'ram'], t('issue.ram', { board: p.board.ram, ram: p.ram.type }))
  if (!p.case.fits.includes(p.board.size))
    add('size', ['board', 'case'], t('issue.size', { size: p.board.size }))
  if (p.gpu.length > p.case.gpuMax)
    add('gpuLength', ['gpu', 'case'], t('issue.gpuLength', { len: p.gpu.length, max: p.case.gpuMax }))
  const watts = neededWatts(p.cpu, p.gpu)
  if (p.psu.watts < watts) add('watts', ['gpu', 'psu'], t('issue.watts', { need: watts, has: p.psu.watts }))
  if (p.cooler.rad === 0 && p.cooler.height > p.case.coolerMax)
    add('coolerHeight', ['case', 'cooler'], t('issue.coolerHeight', { h: p.cooler.height, max: p.case.coolerMax }))
  if (p.cooler.rad > p.case.radMax)
    add('radiator', ['case', 'cooler'], t('issue.radiator', { rad: p.cooler.rad, max: p.case.radMax }))
  if (p.cooler.type === 'fourni') {
    if (!p.cpu.boxedCooler) add('stockCooler', ['cpu', 'cooler'], t('issue.stockCooler'))
  } else if (p.cooler.tdp < p.cpu.watts * 1.2) {
    add('cooling', ['cpu', 'cooler'], t('issue.cooling', { w: p.cpu.watts }))
  }
  if (weakVrm(p.cpu, p.board))
    add('vrm', ['cpu', 'board'], t('issue.vrm', { w: p.cpu.watts }))
  if (p.gpu.vendor === 'integre' && !p.cpu.igpu)
    add('display', ['cpu', 'gpu'], t('issue.display'))
  return out
}
