/**
 * Le chat gratuit, avec Workers AI de Cloudflare. L'IA ne compose rien : elle répond et reformule la demande,
 * puis le site l'applique avec son propre moteur (src/core/wishes.ts). Elle ne reçoit ni catalogue ni config :
 * rien à tenir à jour ici, et rien de verrouillé à révéler.
 */

/** Ce qu'on utilise de la liaison `AI` du Worker. */
export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>
}

export interface ChatQuestion {
  message: string
  history: { role: 'user' | 'assistant'; text: string }[]
}

export interface ChatAnswer {
  reply: string
  /** La demande réécrite simplement, vide s'il n'y a rien à changer. */
  command: string
}

// Ouvert à l'offre gratuite (certains modèles sont réservés à l'offre payante).
export const FREE_MODEL = '@cf/google/gemma-4-26b-a4b-it'

const SYSTEM = `Tu es le conseiller d'Établi, un site français qui compose des PC et des setups de bureau.
Réponds UNIQUEMENT avec un objet JSON : {"reply":"...","command":"..."}
- reply : en français, tutoiement, une à trois phrases simples. Le site applique les changements à la config dès ta réponse : parle au présent (« Je mets un watercooling »), ne promets rien pour plus tard, ne demande pas d'attendre. Ne cite aucun prix, aucun chiffre de performance et ne dis pas quelles pièces seront choisies : le site les affiche.
- command : les changements demandés, réécrits en mots courts séparés par des virgules, en gardant les marques, modèles, jeux et montants exacts de la personne. N'ajoute rien qu'elle n'a pas demandé. Chaîne vide si elle pose seulement une question.
Exemples de command : "MSI, blanc" ; "PC 1200 €, pour jouer à CS2, pas de RGB" ; "plus de mémoire" ; "moins cher" ; "+200 €" ; "écran 27 pouces 240 Hz".
Si le message ne parle ni de PC, ni de setup, ni de matériel, dis-le en une phrase et laisse command vide.`

/** Le texte rendu par le modèle, quel que soit le format de réponse du modèle choisi. */
export function textOf(raw: unknown): string {
  const r = raw as { response?: unknown; choices?: { message?: { content?: unknown } }[] } | null
  const text = r?.choices?.[0]?.message?.content ?? r?.response
  return typeof text === 'string' ? text : ''
}

export function readAnswer(text: string): ChatAnswer {
  const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  const data = JSON.parse(json) as { reply?: unknown; command?: unknown }
  if (typeof data.reply !== 'string' || !data.reply.trim()) throw new Error('Réponse de l’IA illisible')
  return { reply: data.reply.trim().slice(0, 800), command: typeof data.command === 'string' ? data.command.trim().slice(0, 600) : '' }
}

/** Interface en anglais : la réponse en anglais, la commande toujours en français (le lecteur du site est français d'abord). */
const ENGLISH = `\nLa personne utilise le site en anglais : écris reply en anglais (ton direct et amical, mêmes règles). Écris toujours command en français, avec les mots des exemples.`

export async function chat(ai: AiBinding, question: ChatQuestion, lang: 'fr' | 'en' = 'fr'): Promise<ChatAnswer> {
  const raw = await ai.run(FREE_MODEL, {
    messages: [
      { role: 'system', content: lang === 'en' ? SYSTEM + ENGLISH : SYSTEM },
      ...question.history.slice(-6).map((h) => ({ role: h.role, content: h.text })),
      { role: 'user', content: question.message },
    ],
    max_tokens: 400,
    temperature: 0.2,
    chat_template_kwargs: { enable_thinking: false },
  })
  return readAnswer(textOf(raw))
}
