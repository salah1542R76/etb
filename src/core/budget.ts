import type { Resolution, Usage } from './model'

/** Part du budget total qui va au PC, selon ce qu'on en fait. */
const PC_SHARE: Record<Usage, number> = { jeux: 0.66, esport: 0.68, stream: 0.62, creation: 0.64, rendu3d: 0.66, ia: 0.74, bureau: 0.55 }

/**
 * Sépare un budget total entre le PC et le reste (écran, bureau, chaise, clavier…).
 * Le PC prend la plus grande part ; plus le budget grandit, plus le reste en prend, car un bureau
 * et une chaise de qualité coûtent leur prix quel que soit le PC.
 */
export function splitTotal(total: number, usage: Usage, resolution: Resolution): { budget: number; gearBudget: number } {
  const all = Number.isFinite(total) ? Math.max(0, Math.min(total, 40000)) : 0
  if (all === 0) return { budget: 0, gearBudget: 0 }
  // Le 4K demande une carte plus forte : un peu plus pour le PC.
  const share = PC_SHARE[usage] + (resolution === '4k' ? 0.02 : 0) - Math.min(0.12, Math.max(0, all - 2000) / 30000)
  // Le reste ne descend pas sous 250 € (sauf budget minuscule) : un PC sans écran ni chaise ne sert à rien.
  const gearFloor = Math.min(250, all * 0.3)
  const budget = Math.min(Math.round((all * share) / 50) * 50, Math.floor((all - gearFloor) / 50) * 50)
  return { budget, gearBudget: all - budget }
}
