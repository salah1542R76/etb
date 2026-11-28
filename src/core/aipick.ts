import { issues } from './compat'
import { compose, customise, pickable } from './composer'
import type { Build, Cpu, Gpu, Prefs } from './model'

/**
 * « L'IA choisit » : elle ne prend que le processeur et la carte graphique, dans une courte liste tirée du catalogue.
 * Le site compose le reste, et vérifie budget, compatibilité et puissance. Elle ne peut inventer ni pièce ni prix.
 */
export interface Option<P> {
  part: P
  price: number
}

export interface Offer {
  /** La config que le site composerait sans l'IA : la référence. */
  base: Build
  cpus: Option<Cpu>[]
  gpus: Option<Gpu>[]
  /** Ce que processeur et carte peuvent coûter ensemble, au prix du reste de la config de référence. */
  allowance: number
}

/** Au plus autant de choix par liste : de quoi hésiter, sans noyer un petit modèle. */
const MAX = 12

const WORK = ['creation', 'rendu3d', 'ia']

/** Assez puissante pour remplacer celle du site : l'IA peut préférer autre chose, pas nettement moins bien. */
function strong(prefs: Prefs, base: Build, p: Cpu | Gpu): boolean {
  const ref = base.parts[p.kind]
  if (prefs.usage === 'ia' && p.kind === 'gpu') return p.vram >= base.parts.gpu.vram
  if (WORK.includes(prefs.usage)) return p.work >= ref.work * 0.85
  return p.game >= ref.game * (p.kind === 'gpu' ? 0.9 : 0.85)
}

/** Ce qu'on propose à l'IA. Rien quand il n'y a pas de vrai choix : bureautique, budget trop court, une seule option. */
export function offerFor(prefs: Prefs): Offer | undefined {
  if (prefs.usage === 'bureau') return undefined
  const base = compose(prefs)
  if (base.missing > 0) return undefined
  const paid = (kind: 'cpu' | 'gpu') => base.lines.find((l) => l.part.kind === kind)!.price
  const allowance = Math.floor(prefs.budget - (base.total - paid('cpu') - paid('gpu')))
  const all = pickable(prefs)
  const keep = <P extends Cpu | Gpu>(list: Option<P>[]) => {
    // La pièce du site reste toujours dans la liste ; les autres, les plus puissantes d'abord.
    const mine = list.find((o) => o.part.id === base.parts[o.part.kind].id)
    const others = list
      .filter((o) => o !== mine && o.part.id !== 'gpu-none' && o.price <= allowance && strong(prefs, base, o.part))
      .sort((a, b) => b.part.game - a.part.game || a.price - b.price)
    return (mine ? [mine, ...others] : others).slice(0, MAX).sort((a, b) => a.price - b.price)
  }
  const cpus = keep(all.cpus)
  const gpus = keep(all.gpus)
  return cpus.length && gpus.length && cpus.length * gpus.length > 1 ? { base, cpus, gpus, allowance } : undefined
}

export type Verdict = { ok: true; build: Build } | { ok: false; reason: 'inconnu' | 'budget' | 'montage' }

/** Le choix de l'IA passe-t-il ? On vérifie la config exacte que le site afficherait. */
export function judge(prefs: Prefs, offer: Offer, cpu: string, gpu: string): Verdict {
  if (!offer.cpus.some((o) => o.part.id === cpu) || !offer.gpus.some((o) => o.part.id === gpu)) return { ok: false, reason: 'inconnu' }
  const build = customise(prefs, { cpu, gpu })
  if (build.parts.cpu.id !== cpu || build.parts.gpu.id !== gpu || issues(build.parts).length) return { ok: false, reason: 'montage' }
  return build.missing > 0 ? { ok: false, reason: 'budget' } : { ok: true, build }
}
