import { judge, offerFor, type Offer, type Option } from '../src/core/aipick'
import type { Cpu, Gpu, Prefs } from '../src/core/model'
import { FREE_MODEL, textOf, type AiBinding } from './freeai'

export type Picked =
  | { status: 'choisi'; cpu: string; gpu: string }
  /** L'IA s'est trompée deux fois : le site garde sa config. */
  | { status: 'refuse'; reason: keyof typeof WHY }
  /** Pas de vrai choix à faire : l'IA n'est pas appelée. */
  | { status: 'sans-choix' }

const WHY = { inconnu: 'un id n’est pas dans les listes', budget: 'le total dépasse le budget', montage: 'ces pièces ne se montent pas ensemble dans ce budget', illisible: 'la réponse n’est pas le JSON demandé' }

const SYSTEM = `Tu choisis le processeur et la carte graphique d'un PC, uniquement dans les listes données.
Réponds UNIQUEMENT avec un objet JSON : {"cpu":"<id>","gpu":"<id>"}
Règles : recopie les id exactement. Le prix du processeur plus le prix de la carte ne doit pas dépasser le maximum indiqué. Dans cette limite, prends l'ensemble le plus adapté à l'usage : en jeu, la carte graphique compte le plus ; pour le calcul et la création, regarde le repère de calcul.`

const line = (o: Option<Cpu | Gpu>) =>
  `${o.part.id} | ${o.part.brand} ${o.part.name} | ${Math.round(o.price)} € | jeu ${o.part.game} | calcul ${o.part.work}${o.part.kind === 'gpu' ? ` | ${o.part.vram} Go` : ''}`

export const question = (prefs: Prefs, offer: Offer) =>
  [`Usage : ${prefs.usage}. Écran : ${prefs.resolution}. Maximum pour les deux pièces ensemble : ${offer.allowance} €.`, 'Processeurs :', ...offer.cpus.map(line), 'Cartes graphiques :', ...offer.gpus.map(line)].join('\n')

export function readPick(text: string): { cpu: string; gpu: string } | undefined {
  try {
    const data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { cpu?: unknown; gpu?: unknown }
    return typeof data.cpu === 'string' && typeof data.gpu === 'string' ? { cpu: data.cpu.trim(), gpu: data.gpu.trim() } : undefined
  } catch {
    return undefined
  }
}

/** Deux essais : au second, l'IA sait pourquoi le premier a été refusé. */
export async function pick(ai: AiBinding, prefs: Prefs): Promise<Picked> {
  const offer = offerFor(prefs)
  if (!offer) return { status: 'sans-choix' }
  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: question(prefs, offer) },
  ]
  let reason: keyof typeof WHY = 'illisible'
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = textOf(await ai.run(FREE_MODEL, { messages: [...messages], max_tokens: 120, temperature: 0.2, chat_template_kwargs: { enable_thinking: false } }))
    const found = readPick(text)
    const verdict = found && judge(prefs, offer, found.cpu, found.gpu)
    if (found && verdict?.ok) return { status: 'choisi', ...found }
    reason = verdict && !verdict.ok ? verdict.reason : 'illisible'
    messages.push({ role: 'assistant', content: text.slice(0, 300) || '{}' }, { role: 'user', content: `Refusé : ${WHY[reason]}. Réponds avec un autre choix, en JSON.` })
  }
  return { status: 'refuse', reason }
}
