import { offerFor, type Offer, type Pair } from '../src/core/aipick'
import type { Prefs } from '../src/core/model'
import { FREE_MODEL, textOf, type AiBinding } from './freeai'

export type Picked =
  | { status: 'choisi'; cpu: string; gpu: string }
  /** Deux réponses illisibles : le site garde sa config. */
  | { status: 'refuse' }
  /** Pas de vrai choix à faire : l'IA n'est pas appelée. */
  | { status: 'sans-choix' }

const SYSTEM = `Tu choisis le meilleur PC parmi une liste numérotée. Tous respectent déjà le budget et sont compatibles.
Réponds UNIQUEMENT avec un objet JSON : {"choix":<numéro>}
En jeu, la carte graphique compte le plus, puis le processeur. Pour le calcul et la création, regarde les repères de calcul. À puissance proche, préfère le matériel neuf à l'occasion, puis le moins cher.`

const used = (pair: Pair, kind: 'cpu' | 'gpu') => (pair.build.lines.find((l) => l.part.kind === kind)!.store === 'leboncoin' ? 'occasion' : 'neuf')

const line = (p: Pair, i: number) =>
  `${i + 1}. ${Math.round(p.build.total)} € | ${p.cpu.name} (${used(p, 'cpu')}, jeu ${p.cpu.game}, calcul ${p.cpu.work}) | ${p.gpu.chip} ${p.gpu.vram} Go (${used(p, 'gpu')}, jeu ${p.gpu.game}, calcul ${p.gpu.work})`

export const question = (prefs: Prefs, offer: Offer) =>
  [`Budget : ${prefs.budget} €. Usage : ${prefs.usage}. Écran : ${prefs.resolution}.`, ...offer.pairs.map(line)].join('\n')

/** Le numéro choisi, de 1 à `count` ; rien si la réponse n'en donne pas. */
export function readPick(text: string, count: number): number | undefined {
  try {
    const data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as { choix?: unknown }
    const n = Number(data.choix)
    return Number.isInteger(n) && n >= 1 && n <= count ? n : undefined
  } catch {
    return undefined
  }
}

export async function pick(ai: AiBinding, prefs: Prefs): Promise<Picked> {
  const offer = offerFor(prefs)
  if (!offer) return { status: 'sans-choix' }
  const messages = [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: question(prefs, offer) },
  ]
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = textOf(await ai.run(FREE_MODEL, { messages: [...messages], max_tokens: 60, temperature: 0.2, chat_template_kwargs: { enable_thinking: false } }))
    const n = readPick(text, offer.pairs.length)
    if (n) return { status: 'choisi', cpu: offer.pairs[n - 1]!.cpu.id, gpu: offer.pairs[n - 1]!.gpu.id }
    messages.push({ role: 'assistant', content: text.slice(0, 300) || '{}' }, { role: 'user', content: `Réponds seulement {"choix":<numéro de 1 à ${offer.pairs.length}>}.` })
  }
  return { status: 'refuse' }
}
