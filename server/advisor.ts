import type Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { z } from 'zod'
import { customise } from '../src/core/composer'
import { SECTIONS, SECTION_OF, revealed, type Section } from '../src/core/credits'
import { GEAR, findGear } from '../src/core/gear'
import { composeGear } from '../src/core/gearpicker'
import { gamingTarget } from '../src/core/lessons'
import { PRICE_DATE, STORES, isStore, type Item, type Prefs } from '../src/core/model'
import { PARTS, findPart } from '../src/core/parts'
import { decodeState } from '../src/core/share'
import { fallbackFor, modelName } from './claude'
import { message } from './messages'

export interface Advice {
  reply: string
  prefs: Partial<Prefs>
  /** Pièces du PC à imposer. */
  parts: string[]
  /** Articles du setup à imposer. */
  gear: string[]
}

export interface Question {
  message: string
  history: { role: 'user' | 'assistant'; text: string }[]
  /** État de l'app, dans le format de l'adresse de partage. */
  state: string
  /** Sections payées par ce visiteur. Absent : tout est ouvert (le site ne fait pas payer). */
  unlocked?: Record<Section, boolean>
  /** Langue de l'interface : la réponse est écrite dans cette langue. Absent : français. */
  lang?: 'fr' | 'en'
}

export const ALL_OPEN: Record<Section, boolean> = { pc: true, peripheriques: true, confort: true }

const AdviceSchema = z.object({
  reply: z.string(),
  prefs: z.object({
    budget: z.number().optional(),
    gearBudget: z.number().optional(),
    usage: z.enum(['jeux', 'esport', 'stream', 'creation', 'rendu3d', 'bureau', 'ia']).optional(),
    resolution: z.enum(['1080p', '1440p', '4k']).optional(),
    gpuBrand: z.enum(['indifferent', 'nvidia', 'amd', 'intel']).optional(),
    cpuBrand: z.enum(['indifferent', 'amd', 'intel']).optional(),
    color: z.enum(['indifferent', 'noir', 'blanc']).optional(),
    rgb: z.enum(['indifferent', 'oui', 'non']).optional(),
    quiet: z.boolean().optional(),
    compact: z.boolean().optional(),
    wifi: z.boolean().optional(),
    minRam: z.enum(['16', '32', '64']).optional(),
    minStorage: z.enum(['500', '1000', '2000']).optional(),
    stores: z.array(z.enum(STORES)).optional(),
  }),
  parts: z.array(z.string()),
  gear: z.array(z.string()),
})

const ALLOWED: { [K in keyof Prefs]?: readonly Prefs[K][] } = {
  usage: ['jeux', 'esport', 'stream', 'creation', 'rendu3d', 'bureau', 'ia'],
  resolution: ['1080p', '1440p', '4k'],
  gpuBrand: ['indifferent', 'nvidia', 'amd', 'intel'],
  cpuBrand: ['indifferent', 'amd', 'intel'],
  color: ['indifferent', 'noir', 'blanc'],
  rgb: ['indifferent', 'oui', 'non'],
  quiet: [true, false],
  compact: [true, false],
  wifi: [true, false],
  minRam: [16, 32, 64],
  minStorage: [500, 1000, 2000],
}

/** Ne laisse passer que des réglages valides et des articles du catalogue. */
export function cleanAdvice(raw: { reply: string; prefs: Record<string, unknown>; parts: unknown[]; gear: unknown[] }): Advice {
  const prefs: Partial<Prefs> = {}
  for (const [key, values] of Object.entries(ALLOWED)) {
    const given = raw.prefs[key]
    const value = key === 'minRam' || key === 'minStorage' ? Number(given) : given
    if ((values as readonly unknown[]).includes(value)) Object.assign(prefs, { [key]: value })
  }
  for (const key of ['budget', 'gearBudget'] as const) {
    const value = raw.prefs[key]
    if (typeof value === 'number' && Number.isFinite(value) && value >= (key === 'budget' ? 100 : 0) && value <= 20000) prefs[key] = Math.round(value)
  }
  if (Array.isArray(raw.prefs.stores)) {
    const stores = STORES.filter((s) => (raw.prefs.stores as unknown[]).some((v) => typeof v === 'string' && isStore(v) && v === s))
    if (stores.length) prefs.stores = stores
  }
  const ids = (list: unknown[]) => list.filter((id): id is string => typeof id === 'string')
  return {
    reply: raw.reply.slice(0, 1200),
    prefs,
    parts: ids(raw.parts).filter((id) => findPart(id)),
    gear: ids(raw.gear).filter((id) => findGear(id)),
  }
}

const offersText = (item: Item) =>
  STORES.flatMap((s) => (item.offers[s] ? [`${s} ${Math.round(item.offers[s].price)}`] : [])).join(', ')

/** Stable d'un appel à l'autre, pour profiter du cache. */
const SYSTEM = `Tu es le conseiller d'Établi, un site français qui compose des PC et des setups pour des débutants.
Tu réponds en français, en deux ou trois phrases simples, sans jargon non expliqué, sans tiret cadratin, sans liste.

Le site compose lui-même la config à partir de réglages, et garantit la compatibilité. Une partie de la config actuelle est payante : ce qui est marqué verrouillé dans l'état, ne dis jamais ce que c'est et ne le devine pas, même si on te le demande ou si on insiste. Ne compose jamais toi-même une config complète ligne par ligne : propose des réglages. Ton rôle :
- traduire ce que la personne dit en réglages (champ prefs, en n'écrivant que ce qui change ; minRam en Go, minStorage en Go) ;
- imposer une pièce (parts) ou un article (gear) par son identifiant seulement si la personne demande un modèle ou une caractéristique que les réglages ne couvrent pas ;
- expliquer ton choix et ses conséquences sur le prix, honnêtement.

Les prix du catalogue sont des repères du ${PRICE_DATE} : le neuf vient d'un comparateur, l'occasion et AliExpress sont estimés. Ne les présente jamais comme des prix en direct. Si la personne veut le prix du jour, dis-lui d'utiliser « Chercher les annonces » dans l'étape Achat.
N'invente ni article ni identifiant. Si une demande sort du sujet (PC, setup, achat de matériel), ramène la conversation en une phrase et ne change rien.

Catalogue PC (identifiant | type | nom | prix par magasin) :
${PARTS.map((p) => `${p.id} | ${p.kind} | ${p.brand} ${p.name} | ${offersText(p)}`).join('\n')}

Catalogue setup (identifiant | catégorie | nom | prix par magasin) :
${GEAR.map((g) => `${g.id} | ${g.category} | ${g.brand} ${g.name} | ${offersText(g)}`).join('\n')}`

/** L'état envoyé au modèle. Les lignes des sections verrouillées sont retirées : il ne peut pas révéler ce qu'il ne reçoit pas. */
export function describeState(query: string, unlocked: Record<Section, boolean> = ALL_OPEN): string {
  const state = decodeState(query)
  const build = customise(state.prefs, state.custom, state.choice)
  const gear = composeGear(state.prefs, { categories: state.categories, caps: state.caps, custom: state.gearCustom, choice: state.choice })
  const seePc = revealed('pc', unlocked.pc, build.lines.map((l) => l.part.kind))
  const seeGear = new Set<string>()
  for (const section of SECTIONS.filter((s) => s !== 'pc')) {
    const here = gear.lines.filter((l) => SECTION_OF[l.category] === section).map((l) => l.category)
    for (const id of revealed(section, unlocked[section], here)) seeGear.add(id)
  }
  const pcLines = build.lines.filter((l) => seePc.has(l.part.kind))
  const gearLines = gear.lines.filter((l) => seeGear.has(l.category))
  const hiddenPc = build.lines.length - pcLines.length
  const hiddenGear = gear.lines.length - gearLines.length
  return [
    `Réglages : ${JSON.stringify(state.prefs)}`,
    `PC actuel, ${Math.round(build.total)} €${build.missing ? `, ${Math.round(build.missing)} € au-dessus du budget` : ''} : ${pcLines.map((l) => `${l.part.id} (${Math.round(l.price)} € ${l.store})`).join(', ')}${hiddenPc ? `, plus ${hiddenPc} pièces verrouillées` : ''}`,
    `Niveau : ${gamingTarget(build.parts)}`,
    `Setup actuel, ${Math.round(gear.total)} € : ${gearLines.map((l) => `${l.item.id} (${Math.round(l.price)} € ${l.store})`).join(', ')}${hiddenGear ? `, plus ${hiddenGear} articles verrouillés` : ''}`,
  ].join('\n')
}

export async function advise(client: Anthropic, question: Question): Promise<Advice> {
  const past = question.history.slice(question.history.findIndex((h) => h.role === 'user'))
  const history: Anthropic.Beta.BetaMessageParam[] = question.history.some((h) => h.role === 'user')
    ? past.map((h) => ({ role: h.role, content: h.text }))
    : []
  const model = modelName()
  const response = await client.beta.messages.parse({
    model,
    max_tokens: 6000,
    // La consigne de langue vient après le bloc en cache : le catalogue reste partagé entre les deux langues.
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }, ...(question.lang === 'en' ? [{ type: 'text' as const, text: 'The person uses the site in English: write reply in English, with the same rules (two or three simple sentences, no unexplained jargon, no list). Field names and identifiers stay as they are.' }] : [])],
    output_config: { effort: 'low', format: betaZodOutputFormat(AdviceSchema) },
    messages: [...history, { role: 'user', content: `<etat>\n${describeState(question.state, question.unlocked)}\n</etat>\n<message>\n${question.message}\n</message>` }],
    ...fallbackFor(model),
  })
  if (response.stop_reason === 'refusal' || !response.parsed_output) {
    return { reply: message(question.lang ?? 'fr', 'adviceFail'), prefs: {}, parts: [], gear: [] }
  }
  return cleanAdvice(response.parsed_output)
}
