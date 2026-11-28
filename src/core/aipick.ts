import { issues } from './compat'
import { fingerprint } from './credits'
import { compose, customise, pickable } from './composer'
import type { SharedState } from './share'
import type { Build, Cpu, Gpu, Prefs } from './model'

/**
 * « L'IA choisit » : le site prépare quelques PC complets du catalogue, déjà vérifiés (budget, compatibilité),
 * qui diffèrent par le processeur et la carte graphique ; l'IA en choisit un. Elle ne peut ni inventer une pièce
 * ni un prix, ni dépasser le budget.
 */
export interface Pair {
  cpu: Cpu
  gpu: Gpu
  build: Build
}

export interface Offer {
  /** La config que le site composerait sans l'IA : la référence, toujours dans la liste. */
  base: Build
  pairs: Pair[]
}

const MAX_PAIRS = 8
/** Une vérification compose un PC entier : on en borne le nombre pour répondre vite. */
const MAX_CHECKS = 60
/** Un processeur qui échoue deux fois coûte trop cher en carte mère ou en mémoire : on passe au suivant. */
const CPU_FAILS = 2
/** Au plus tant de couples avec la même puce graphique ou le même processeur : des choix vraiment différents. */
const PER_GPU = 2
const PER_CPU = 3

const WORK = ['creation', 'rendu3d', 'ia']

/** Assez puissante pour remplacer celle du site : l'IA peut préférer autre chose, pas nettement moins bien. */
function strong(prefs: Prefs, base: Build, p: Cpu | Gpu): boolean {
  if (prefs.usage === 'ia' && p.kind === 'gpu') return p.vram >= base.parts.gpu.vram
  if (WORK.includes(prefs.usage)) return p.work >= base.parts[p.kind].work * 0.85
  return p.game >= base.parts[p.kind].game * (p.kind === 'gpu' ? 0.9 : 0.85)
}

export type Verdict = { ok: true; build: Build } | { ok: false; reason: 'montage' | 'budget' }

/** Ce couple passe-t-il ? On vérifie la config exacte que le site afficherait. */
export function judge(prefs: Prefs, cpu: string, gpu: string): Verdict {
  const build = customise(prefs, { cpu, gpu })
  if (build.parts.cpu.id !== cpu || build.parts.gpu.id !== gpu || issues(build.parts).length) return { ok: false, reason: 'montage' }
  return build.missing > 0 ? { ok: false, reason: 'budget' } : { ok: true, build }
}

/** Ce qu'on propose à l'IA. Rien quand il n'y a pas de vrai choix : bureautique, budget trop court, un seul PC possible. */
export function offerFor(prefs: Prefs): Offer | undefined {
  if (prefs.usage === 'bureau') return undefined
  const base = compose(prefs)
  if (base.missing > 0 || base.parts.gpu.vendor === 'integre') return undefined
  const all = pickable(prefs)
  const keep = <P extends Cpu | Gpu>(list: { part: P; price: number }[]) =>
    list.filter((o) => o.part.id !== 'gpu-none' && o.price < prefs.budget && strong(prefs, base, o.part))
  const work = WORK.includes(prefs.usage)
  const power = (p: Cpu | Gpu) => (work ? p.work : p.game)
  // Plus cher que ce que le site met dans ces deux pièces, plus un quart : le reste du PC ne suivrait pas.
  const ceiling = base.lines.filter((l) => l.part.kind === 'cpu' || l.part.kind === 'gpu').reduce((n, l) => n + l.price, 0) * 1.25
  const gpus = keep(all.gpus)
  const wanted = keep(all.cpus)
    .flatMap((c) => gpus.map((g) => ({ c, g, score: power(g.part) * (work ? 0.5 : 0.7) + power(c.part) * (work ? 0.5 : 0.3), price: c.price + g.price })))
    .filter((x) => x.price <= ceiling)
    .sort((a, b) => b.score - a.score || a.price - b.price)

  const pairs: Pair[] = [{ cpu: base.parts.cpu, gpu: base.parts.gpu, build: base }]
  const count = (match: (p: Pair) => boolean) => pairs.filter(match).length
  let checks = 0
  const failed = new Map<string, number>()
  for (const { c, g } of wanted) {
    if (pairs.length >= MAX_PAIRS || checks >= MAX_CHECKS) break
    if (count((p) => p.gpu.chip === g.part.chip) >= PER_GPU || count((p) => p.cpu.id === c.part.id) >= PER_CPU) continue
    if (pairs.some((p) => p.cpu.id === c.part.id && p.gpu.id === g.part.id)) continue
    if ((failed.get(c.part.id) ?? 0) >= CPU_FAILS) continue
    checks++
    const verdict = judge(prefs, c.part.id, g.part.id)
    if (verdict.ok) pairs.push({ cpu: c.part, gpu: g.part, build: verdict.build })
    else failed.set(c.part.id, (failed.get(c.part.id) ?? 0) + 1)
  }
  return pairs.length > 1 ? { base, pairs: pairs.sort((a, b) => a.build.total - b.build.total) } : undefined
}

/** Le choix de l'IA pour une config : son processeur et sa carte graphique. `null` : on garde le choix du site. */
export type AiChoice = { cpu: string; gpu: string } | null

/**
 * Les pièces à imposer : celles de l'IA, et par-dessus celles de la personne, qui passent toujours avant.
 * Si l'ensemble ne tient plus (budget dépassé, pièce qui ne se pose pas), le choix de l'IA est écarté.
 */
export function pinsWith(prefs: Prefs, custom: SharedState['custom'], choice: SharedState['choice'], ai: AiChoice | undefined): SharedState['custom'] {
  if (!ai) return custom
  const under: SharedState['custom'] = {}
  if (!custom.cpu) under.cpu = ai.cpu
  if (!custom.gpu) under.gpu = ai.gpu
  const pins = { ...under, ...custom }
  const build = customise(prefs, pins, choice)
  if (!Object.entries(pins).every(([kind, id]) => build.parts[kind as keyof typeof build.parts].id === id)) return custom
  if (!build.missing) return pins
  // Avec des pièces choisies à la main qui dépassent déjà, l'IA reste tant qu'elle n'aggrave rien.
  return Object.keys(custom).length > 0 && build.missing <= customise(prefs, custom, choice).missing ? pins : custom
}

/** Reconnaît une config pour l'IA : l'empreinte payée ne voit ni les marques, ni la puce voulue, ni le refroidissement. */
export const pickKey = (prefs: Prefs): string =>
  `${fingerprint(prefs, 'pc')}|${JSON.stringify([prefs.cooling, prefs.brands ?? {}, prefs.avoidBrands ?? [], prefs.gpuChip ?? ''])}`
