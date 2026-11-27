import { DurableObject, type DurableObjectState } from 'cloudflare:workers'
import { Hono } from 'hono'
import { apiFrom, ledgerName, paymentsFrom, type GuardMaker } from './assemble'
import { readChunks, writeChunks } from './chunkstore'
import type { AiBinding } from './freeai'
import { createGuard, type DayCount } from './guard'
import { securityHeaders } from './headers'
import { openLedgerOn, type Ledger } from './ledger-core'

/**
 * Le site sur Cloudflare (offre gratuite). Les pages et les images sont servies par Cloudflare sans passer par ici.
 * Les adresses /api/ vont toutes à UN SEUL Durable Object : il garde le registre des crédits en mémoire, l'écrit dans
 * son stockage durable et traite les mouvements un par un, comme le faisait le serveur Node avec son fichier.
 */

interface Namespace {
  idFromName(name: string): unknown
  get(id: unknown): { fetch(request: Request): Promise<Response> }
}

/** Au-delà, on prévient dans les journaux : le registre approche de ce que le stockage accepte (voir chunkstore.ts). */
const WARN_AT = 8_000_000

const digest = async (text: string) => {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Compare deux secrets sans rien laisser deviner par le temps de réponse : on compare leurs empreintes. */
async function sameSecret(given: string | null, expected: string | undefined): Promise<boolean> {
  // Un secret trop court se devine : sans lui assez long, la copie du registre reste fermée.
  if (!given || !expected || expected.length < 24) return false
  const [a, b] = await Promise.all([digest(given), digest(expected)])
  return a === b
}

export class Etabli extends DurableObject {
  private app: Hono | undefined
  private ledger: Ledger | undefined
  private readonly freeAi: AiBinding | undefined
  private starting: Promise<void> | undefined
  private readonly storage: DurableObjectState['storage']

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env)
    this.storage = ctx.storage
    this.freeAi = (env as { AI?: AiBinding }).AI
    // Rien ne répond avant que le registre soit lu.
    void ctx.blockConcurrencyWhile(() => this.ensureStarted())
  }

  /**
   * Lit le registre et monte l'API. En cas d'échec (registre illisible, réglage faux), le site ne répond plus rien
   * d'autre qu'une erreur plutôt que de repartir d'un registre vide, mais la copie de sauvegarde reste accessible, et
   * chaque requête retente.
   */
  private ensureStarted(): Promise<void> {
    if (this.app) return Promise.resolve()
    this.starting ??= this.start()
      .catch((error: unknown) => console.error('[démarrage]', error instanceof Error ? `${error.name}: ${error.message}` : error))
      .finally(() => {
        this.starting = undefined
      })
    return this.starting
  }

  private async start(): Promise<void> {
    const saved = await this.storage.get(['guard:ai', 'guard:pay', 'guard:mail', 'guard:withdraw'])
    // Un registre par mode Stripe : passer en réel ouvre un registre vierge, sans les crédits de test.
    const name = ledgerName(process.env)
    const initial = await readChunks(this.storage, name)
    const ledger = openLedgerOn({
      initial,
      label: `stockage Cloudflare (${name})`,
      write: async (text) => {
        if (text.length > WARN_AT) console.warn(`[registre] ${text.length} caractères : il approche de la limite du stockage, voir LISEZMOI.md`)
        await writeChunks(this.storage, text, undefined, name)
      },
    })
    // Le compteur du jour protège la facture Claude : il est mis de côté à chaque appel accepté, pour qu'un réveil de l'objet ne le remette pas à zéro.
    const storage = this.storage
    const makeGuard: GuardMaker = (name, options) => {
      const guard = createGuard(options)
      guard.restore(saved.get(`guard:${name}`) as DayCount)
      return {
        ...guard,
        take(ip) {
          const verdict = guard.take(ip)
          if (verdict.ok) void storage.put({ [`guard:${name}`]: guard.snapshot() }).catch(() => undefined)
          return verdict
        },
      }
    }
    const app = new Hono()
    app.use('*', securityHeaders)
    app.use('/api/*', async (c, next) => {
      await next()
      c.header('cache-control', 'no-store')
    })
    app.route('/', apiFrom(process.env, paymentsFrom(process.env, () => ledger, console.warn, makeGuard), makeGuard, this.freeAi))
    this.ledger = ledger
    this.app = app
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url)
    // Copie du registre pour la sauvegarde, réservée à qui connaît ADMIN_TOKEN, et avant tout le reste : elle doit marcher aussi quand le site est arrêté.
    if (url.pathname === '/api/admin/ledger') {
      const given = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? null
      if (!(await sameSecret(given, process.env.ADMIN_TOKEN?.trim()))) return new Response('Non autorisé.', { status: 401 })
      // En marche, la copie passe derrière les mouvements en cours ; à l'arrêt rien n'écrit, on lit le stockage tel quel.
      try {
        const text = this.ledger ? await this.ledger.snapshot() : await readChunks(this.storage, ledgerName(process.env))
        return new Response(text ?? '{}', { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
      } catch (error) {
        console.error('[copie]', error instanceof Error ? `${error.name}: ${error.message}` : error)
        return new Response('Le registre est illisible : voir les journaux Cloudflare.', { status: 500 })
      }
    }
    await this.ensureStarted()
    if (!this.app) return Response.json({ error: 'Le site est arrêté le temps de réparer le registre ou les réglages. Rien n’a été perdu ni modifié. Réessaie plus tard.' }, { status: 503, headers: { 'cache-control': 'no-store' } })
    return this.app.fetch(request)
  }
}

export default {
  fetch(request: Request, env: { ETABLI: Namespace }): Promise<Response> {
    return env.ETABLI.get(env.ETABLI.idFromName('principal')).fetch(request)
  },
}
