import type Anthropic from '@anthropic-ai/sdk'
import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { bestOffer } from '../src/core/composer'
import { findGear } from '../src/core/gear'
import { STORES } from '../src/core/model'
import { decodeState } from '../src/core/share'
import { pick } from './aipick'
import { findPart } from '../src/core/parts'
import { advise as askClaude, type Advice, type Question } from './advisor'
import { findOffers, type Ask, type FoundOffer } from './finder'
import { chat, type AiBinding } from './freeai'
import { visitor, type Guard } from './guard'
import type { Payments } from './payments'
import { langOf, message, say } from './messages'
import { claudePrices } from './prices/claude'
import { checkPrices, type PriceCheck, type PriceProvider } from './prices/registry'

export interface ApiOptions {
  client: Anthropic | undefined
  /** Workers AI : le chat gratuit. Absent hors de Cloudflare. */
  ai?: AiBinding | undefined
  guard: Guard
  /** Absent : pas de paiement, tout le site reste ouvert. */
  payments?: Payments | undefined
  advise?: (client: Anthropic, question: Question) => Promise<Advice>
  find?: (client: Anthropic, ask: Ask) => Promise<FoundOffer[]>
  /** Sources des prix du jour. Par défaut : la recherche web de Claude si sa clé est là. */
  prices?: readonly PriceProvider[]
}

const QuestionSchema = z.object({
  message: z.string().trim().min(1).max(600),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(1500) })).max(12),
  state: z.string().max(2000),
})

const OffersSchema = z.object({ id: z.string().max(60), stores: z.array(z.enum(STORES)).min(1).max(3) })

const CACHE_MAX = 500

// Prix du jour : quelques heures suffisent, et chaque vérification coûte un appel payant.
const PRICE_CACHE_MS = 4 * 3600_000
export const NO_PRICE_SOURCE = message('fr', 'noPriceSource')

export function createApi({ client, ai, guard,payments, advise = askClaude, find = findOffers, prices = client ? [claudePrices(client, find)] : [] }: ApiOptions) {
  const app = new Hono()
  const priceCache = new Map<string, { at: number; check: Promise<PriceCheck> }>()

  const small = bodyLimit({ maxSize: 40_000, onError: (c) => c.json({ error: say(c, 'tooBig') }, 413) })
  // Le webhook de Stripe a sa propre limite, plus large.
  app.use('/api/*', (c, next) => (c.req.path === '/api/stripe/webhook' ? next() : small(c, next)))

  app.get('/api/status', (c) => c.json({ ai: !!client, ...(ai ? { chat: true } : {}), ...(prices.length ? { prices: prices.map((p) => p.label) } : {}), payments: payments?.mode ?? false }))
  if (payments) app.route('/', payments.routes)

  const refuse = (c: Context) => {
    const verdict = guard.take(visitor(c))
    if (verdict.ok) return undefined
    c.header('retry-after', String(verdict.retryAfter))
    const error = say(c, verdict.reason === 'jour' ? 'busyDay' : 'tooMany')
    return c.json({ error }, 429)
  }

  const noKey = (c: Context) => c.json({ error: say(c, 'noKey') }, 503)

  const down = (c: Context, error: unknown) => {
    console.error('[claude]', error instanceof Error ? `${error.name}: ${error.message}` : error)
    return c.json({ error: say(c, 'claudeDown') }, 502)
  }

  const ChatSchema = QuestionSchema.pick({ message: true, history: true })
  app.post('/api/chat', async (c) => {
    if (!ai) return c.json({ error: say(c, 'noChat') }, 503)
    const body = ChatSchema.safeParse(await c.req.json().catch(() => null))
    if (!body.success) return c.json({ error: say(c, 'shortAsk') }, 400)
    const refused = refuse(c)
    if (refused) return refused
    try {
      return c.json(await chat(ai, body.data, langOf(c)))
    } catch (error) {
      // Quota gratuit du jour épuisé ou modèle en panne : le site retombe sur son analyseur.
      console.error('[ia]', error instanceof Error ? `${error.name}: ${error.message}` : error)
      return c.json({ error: say(c, 'aiDown') }, 502)
    }
  })

  // « L'IA choisit » : le serveur construit lui-même les listes depuis le catalogue ; du navigateur il ne prend que les réglages.
  const ComposeSchema = QuestionSchema.pick({ state: true })
  app.post('/api/compose', async (c) => {
    if (!ai) return c.json({ error: say(c, 'noChat') }, 503)
    const body = ComposeSchema.safeParse(await c.req.json().catch(() => null))
    if (!body.success) return c.json({ error: say(c, 'tooBig') }, 400)
    const refused = refuse(c)
    if (refused) return refused
    try {
      return c.json(await pick(ai, decodeState(body.data.state).prefs))
    } catch (error) {
      console.error('[ia]', error instanceof Error ? `${error.name}: ${error.message}` : error)
      return c.json({ error: say(c, 'aiDown') }, 502)
    }
  })

  app.post('/api/advisor', async (c) => {
    if (!client) return noKey(c)
    const body = QuestionSchema.safeParse(await c.req.json().catch(() => null))
    if (!body.success) return c.json({ error: say(c, 'shortAsk') }, 400)
    const refused = refuse(c)
    if (refused) return refused
    try {
      // Le conseiller ne reçoit que ce que ce visiteur a payé de sa config.
      const unlocked = payments?.unlocked(c.req.header('x-wallet'), body.data.state)
      return c.json(await advise(client, { ...body.data, lang: langOf(c), ...(unlocked ? { unlocked } : {}) }))
    } catch (error) {
      return down(c, error)
    }
  })

  // ----- Prix du jour (server/prices) -----
  app.post('/api/prices', async (c) => {
    if (!prices.length) return c.json({ error: say(c, 'noPriceSource') }, 503)
    const body = OffersSchema.safeParse(await c.req.json().catch(() => null))
    const item = body.success ? (findPart(body.data.id) ?? findGear(body.data.id)) : undefined
    if (!body.success || !item) return c.json({ error: say(c, 'unknownItem') }, 400)
    const stores = STORES.filter((s) => body.data.stores.includes(s))
    const key = `${item.id}|${stores.join()}`
    const hit = priceCache.get(key)
    if (hit && Date.now() - hit.at < PRICE_CACHE_MS) return c.json(await hit.check)
    const refused = refuse(c)
    if (refused) return refused
    if (priceCache.size >= CACHE_MAX) priceCache.delete(priceCache.keys().next().value!)
    const price = (bestOffer(item, stores) ?? bestOffer(item, [...STORES]))!.price
    const check = checkPrices(prices, { id: item.id, name: `${item.brand} ${item.name}`, query: item.query, price, stores })
    priceCache.set(key, { at: Date.now(), check })
    const result = await check
    // On ne garde que les réponses complètes : une source muette ou une liste vide se retente au prochain clic.
    if (!result.offers.length || result.sources.some((s) => s.status !== 'ok')) priceCache.delete(key)
    return c.json(result)
  })
  // ----- Fin prix du jour -----

  app.all('/api/*', (c) => c.json({ error: say(c, 'unknownPath') }, 404))

  return app
}
