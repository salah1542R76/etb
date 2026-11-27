import { z } from 'zod'
import { SECTIONS, keyOf, price, type Section } from '../src/core/credits'

/** Ce que le navigateur a le droit de savoir d'un portefeuille. */
export interface WalletView {
  exists: boolean
  credits: number
  /** Clés de déblocage, de la forme `section:empreinte`. */
  unlocks: string[]
}

export type UnlockResult = { ok: true; paid: number; wallet: WalletView } | { ok: false; need: number; wallet: WalletView }

/**
 * Résultat d'une dépense à référence unique. `replay` : cette référence était déjà payée par ce portefeuille, rien n'a été repris ;
 * `paid` et `keys` sont alors ceux du premier passage. `taken` : la référence appartient à un autre portefeuille.
 */
export type SpendResult =
  | { ok: true; paid: number; replay: boolean; at: number; keys: string[]; wallet: WalletView }
  | { ok: false; reason: 'credits'; need: number; wallet: WalletView }
  | { ok: false; reason: 'taken'; wallet: WalletView }

export interface Entry {
  at: number
  wallet: string
  kind: 'grant' | 'spend' | 'revoke' | 'merge'
  delta: number
  ref: string
}

export interface Ledger {
  view(wallet: string): WalletView
  /** Ajoute les crédits d'un achat. `false` quand cet achat (`ref`) a déjà été compté. */
  grant(wallet: string, credits: number, ref: string, paymentIntent?: string): Promise<boolean>
  /** Reprend les crédits d'un achat remboursé. Renvoie ce qui a vraiment été retiré. */
  revoke(paymentIntent: string): Promise<number>
  /** Débloque les sections demandées (section : empreinte de la config), au prix de celles qui restent à payer. */
  unlock(wallet: string, wanted: Partial<Record<Section, string>>): Promise<UnlockResult>
  /**
   * Dépense `credits` une seule fois pour `ref` (par exemple `montage:<id>`), et donne en même temps les clés `keys`, sans supplément.
   * Rejouée avec la même référence, elle ne reprend jamais rien.
   */
  spend(wallet: string, credits: number, ref: string, keys?: readonly string[]): Promise<SpendResult>
  journal(): readonly Entry[]
  /**
   * Le registre complet en texte, pour une copie de sauvegarde. Passe derrière les mouvements déjà demandés :
   * la copie ne montre jamais un état à moitié écrit.
   */
  snapshot(): Promise<string>
  /** Le compte qu'ouvre cette session (empreinte du jeton), ou `undefined` pour un visiteur non connecté. */
  session(tokenHash: string): { email: string; wallet: string } | undefined
  /**
   * Connecte cette session au compte de l'e-mail, créé au besoin. Le portefeuille `from` de l'appareil, s'il n'est
   * celui d'aucun compte, est versé dans le compte, et les paiements qui lui arriveront plus tard aussi.
   */
  login(email: string, tokenHash: string, from?: string): Promise<{ wallet: string }>
  logout(tokenHash: string): Promise<void>
}

/** Sessions gardées par compte : au-delà, la plus ancienne est oubliée (cet appareil devra se reconnecter). */
export const SESSIONS_PER_ACCOUNT = 10
/** Une session sert 90 jours, puis l'appareil redemande un code. */
export const SESSION_TTL = 90 * 24 * 3600_000

/**
 * Le journal est un historique de contrôle, pas la source des crédits : on garde les derniers mouvements pour que le
 * registre, réécrit en entier à chaque mouvement, ne grossisse pas sans fin. L'historique complet des paiements est dans Stripe.
 */
export const JOURNAL_MAX = 5000

const FileSchema = z.object({
  v: z.literal(1),
  wallets: z.record(z.string(), z.object({ credits: z.number().int().min(0), unlocks: z.array(z.string()), since: z.number() })),
  grants: z.record(z.string(), z.object({ wallet: z.string(), credits: z.number().int().positive(), pi: z.string().optional(), revoked: z.boolean().optional() })),
  journal: z.array(z.object({ at: z.number(), wallet: z.string(), kind: z.enum(['grant', 'spend', 'revoke', 'merge']), delta: z.number().int(), ref: z.string() })),
  /** Paiements remboursés ou contestés : un achat qui arrive après eux ne donne rien. */
  voided: z.array(z.string()).default([]),
  /** Comptes, par e-mail : le portefeuille qui les suit d'un appareil à l'autre. */
  accounts: z.record(z.string(), z.object({ wallet: z.string(), since: z.number() })).default({}),
  /** Sessions ouvertes, par empreinte du jeton de l'appareil. */
  sessions: z.record(z.string(), z.object({ email: z.string(), at: z.number() })).default({}),
  /** Portefeuilles d'appareil versés dans un compte : un paiement qui leur arrive après va au compte. */
  merged: z.record(z.string(), z.string()).default({}),
  /** Dépenses à référence unique (montage en 3D…), pour ne jamais débiter deux fois. Absent des registres plus anciens. */
  spends: z.record(z.string(), z.object({ wallet: z.string(), credits: z.number().int().positive(), at: z.number(), keys: z.array(z.string()).default([]) })).default({}),
})

interface Wallet {
  credits: number
  unlocks: string[]
  since: number
}
interface Grant {
  wallet: string
  credits: number
  pi?: string | undefined
  revoked?: boolean | undefined
}

/** Où le registre vit : son contenu au démarrage, et comment le réécrire en entier. */
export interface LedgerSource {
  /** Texte du registre au démarrage, `undefined` s'il n'existe pas encore. */
  initial?: string | undefined
  /** Nom de l'endroit, pour les messages d'erreur. */
  label?: string
  /** Écrit le registre complet. Ne doit jamais le laisser à moitié écrit. */
  write?: (text: string) => Promise<void>
  /** Complément du message quand le contenu est illisible (par exemple où trouver la copie de secours). */
  hint?: string
}

function emptyState() {
  return {
    wallets: new Map<string, Wallet>(),
    grants: new Map<string, Grant>(),
    journal: [] as Entry[],
    voided: new Set<string>(),
    accounts: new Map<string, { wallet: string; since: number }>(),
    sessions: new Map<string, { email: string; at: number }>(),
    merged: new Map<string, string>(),
    spends: new Map<string, { wallet: string; credits: number; at: number; keys: string[] }>(),
  }
}
type State = ReturnType<typeof emptyState>

/** Remplit `state` (vidé d'abord) avec le texte d'un registre. */
function fill(state: State, text: string) {
  const data = FileSchema.parse(JSON.parse(text))
  for (const container of [state.wallets, state.grants, state.voided, state.accounts, state.sessions, state.merged, state.spends]) container.clear()
  state.journal.splice(0)
  for (const [id, w] of Object.entries(data.wallets)) state.wallets.set(id, w)
  for (const [ref, g] of Object.entries(data.grants)) state.grants.set(ref, g)
  state.journal.push(...data.journal.slice(-JOURNAL_MAX))
  for (const pi of data.voided) state.voided.add(pi)
  for (const [email, a] of Object.entries(data.accounts)) state.accounts.set(email, a)
  for (const [hash, s] of Object.entries(data.sessions)) state.sessions.set(hash, s)
  for (const [from, to] of Object.entries(data.merged)) state.merged.set(from, to)
  for (const [ref, spent] of Object.entries(data.spends)) state.spends.set(ref, spent)
}

function parse(source: LedgerSource): State {
  const state = emptyState()
  if (source.initial === undefined) return state
  try {
    fill(state, source.initial)
  } catch (error) {
    // Repartir d'un registre vide effacerait l'argent des clients : on refuse de démarrer.
    throw new Error(`Fichier des crédits illisible (${source.label ?? 'registre'}) : ${error instanceof Error ? error.message : error}.${source.hint ? ` ${source.hint}` : ''}`)
  }
  return state
}

/** Identifiant d'un nouveau portefeuille de compte : 64 caractères hexadécimaux, comme ceux des appareils. */
const newWalletId = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join('')

/**
 * Le registre des crédits. Il vit en mémoire et se réécrit en entier à chaque mouvement par `source.write`
 * (le fichier ou le stockage Cloudflare). Un seul processus à la fois, les mouvements passent un par un.
 * Sans `write`, tout reste en mémoire (les tests).
 */
export function openLedgerOn(source: LedgerSource = {}, now: () => number = Date.now): Ledger {
  const state = parse(source)
  const { wallets, grants, journal, voided, accounts, sessions, merged, spends } = state
  let tail: Promise<unknown> = Promise.resolve()
  const serial = <T>(job: () => Promise<T>): Promise<T> => {
    const run = tail.then(job, job)
    tail = run.catch(() => undefined)
    return run
  }

  const serialize = () =>
    JSON.stringify({ v: 1, wallets: Object.fromEntries(wallets), grants: Object.fromEntries(grants), journal, voided: [...voided], accounts: Object.fromEntries(accounts), sessions: Object.fromEntries(sessions), merged: Object.fromEntries(merged), spends: Object.fromEntries(spends) })

  /** Écrit, et en cas d'échec remet tout comme avant : pour les mouvements qui touchent beaucoup de choses à la fois. */
  async function persistOrUndo(before: string) {
    try {
      await persist()
    } catch (error) {
      fill(state, before)
      throw error
    }
  }

  /** Le portefeuille qui reçoit vraiment un paiement : celui du compte, si ce portefeuille d'appareil y a été versé. */
  const resolve = (wallet: string) => {
    let w = wallet
    for (let i = 0; i < 8 && merged.has(w); i++) w = merged.get(w)!
    return w
  }

  async function persist() {
    if (!source.write) return
    await source.write(serialize())
  }

  /** Ajoute un mouvement au journal et oublie les plus anciens au-delà de JOURNAL_MAX. */
  function record(entry: Entry) {
    journal.push(entry)
    if (journal.length > JOURNAL_MAX) journal.splice(0, journal.length - JOURNAL_MAX)
  }

  const view = (wallet: string): WalletView => {
    const w = wallets.get(wallet)
    return { exists: !!w, credits: w?.credits ?? 0, unlocks: [...(w?.unlocks ?? [])] }
  }

  return {
    view,
    journal: () => [...journal],
    snapshot: () => serial(async () => serialize()),

    grant: async (paidTo, credits, ref, paymentIntent) => {
      if (!Number.isSafeInteger(credits) || credits <= 0) throw new RangeError(`Crédits invalides : ${credits}`)
      return serial(async () => {
        if (grants.has(ref) || (paymentIntent && voided.has(paymentIntent))) return false
        const wallet = resolve(paidTo)
        const fresh = !wallets.has(wallet)
        const w = wallets.get(wallet) ?? { credits: 0, unlocks: [], since: now() }
        wallets.set(wallet, w)
        w.credits += credits
        grants.set(ref, { wallet, credits, pi: paymentIntent })
        record({ at: now(), wallet, kind: 'grant', delta: credits, ref })
        try {
          await persist()
        } catch (error) {
          journal.pop()
          grants.delete(ref)
          w.credits -= credits
          if (fresh) wallets.delete(wallet)
          throw error
        }
        return true
      })
    },

    revoke: (paymentIntent) =>
      serial(async () => {
        if (voided.has(paymentIntent)) return 0
        const found = [...grants].find(([, g]) => g.pi === paymentIntent && !g.revoked)
        // Remboursement vu avant l'achat : on s'en souvient, l'achat qui suit ne donnera rien.
        voided.add(paymentIntent)
        const [ref, grant] = found ?? []
        const w = grant && wallets.get(grant.wallet)
        const removed = Math.min(w ? w.credits : 0, grant?.credits ?? 0)
        if (w) w.credits -= removed
        if (grant) grant.revoked = true
        if (grant) record({ at: now(), wallet: grant.wallet, kind: 'revoke', delta: -removed, ref: ref! })
        try {
          await persist()
        } catch (error) {
          voided.delete(paymentIntent)
          if (grant) {
            journal.pop()
            grant.revoked = undefined
          }
          if (w) w.credits += removed
          throw error
        }
        return removed
      }),

    unlock: (wallet, wanted) =>
      serial(async (): Promise<UnlockResult> => {
        const asked = SECTIONS.flatMap((s) => (typeof wanted[s] === 'string' ? [{ section: s, key: keyOf(s, wanted[s]!) }] : []))
        const w = wallets.get(wallet)
        const owned = new Set(w?.unlocks)
        const todo = asked.filter((a) => !owned.has(a.key))
        const cost = price(todo.map((a) => a.section))
        if (cost === 0) return { ok: true, paid: 0, wallet: view(wallet) }
        if (!w || w.credits < cost) return { ok: false, need: cost, wallet: view(wallet) }
        const keys = todo.map((a) => a.key)
        w.credits -= cost
        w.unlocks.push(...keys)
        record({ at: now(), wallet, kind: 'spend', delta: -cost, ref: keys.join(',') })
        try {
          await persist()
        } catch (error) {
          journal.pop()
          w.unlocks.length -= keys.length
          w.credits += cost
          throw error
        }
        return { ok: true, paid: cost, wallet: view(wallet) }
      }),

    spend: async (wallet, credits, ref, keys = []) => {
      if (!Number.isSafeInteger(credits) || credits <= 0) throw new RangeError(`Crédits invalides : ${credits}`)
      return serial(async (): Promise<SpendResult> => {
        const done = spends.get(ref)
        // Même référence : le premier passage fait foi. Un portefeuille d'appareil versé dans un compte reste le même payeur.
        if (done) return resolve(done.wallet) === resolve(wallet) ? { ok: true, paid: done.credits, replay: true, at: done.at, keys: [...done.keys], wallet: view(wallet) } : { ok: false, reason: 'taken', wallet: view(wallet) }
        const w = wallets.get(wallet)
        if (!w || w.credits < credits) return { ok: false, reason: 'credits', need: credits, wallet: view(wallet) }
        const before = serialize()
        const t = now()
        w.credits -= credits
        for (const key of keys) if (!w.unlocks.includes(key)) w.unlocks.push(key)
        spends.set(ref, { wallet, credits, at: t, keys: [...keys] })
        record({ at: t, wallet, kind: 'spend', delta: -credits, ref })
        await persistOrUndo(before)
        return { ok: true, paid: credits, replay: false, at: t, keys: [...keys], wallet: view(wallet) }
      })
    },

    session: (tokenHash) => {
      const s = sessions.get(tokenHash)
      if (s && now() - s.at > SESSION_TTL) return undefined
      const account = s && accounts.get(s.email)
      return s && account ? { email: s.email, wallet: account.wallet } : undefined
    },

    login: (email, tokenHash, from) =>
      serial(async () => {
        const before = serialize()
        const t = now()
        let account = accounts.get(email)
        if (!account) {
          account = { wallet: newWalletId(), since: t }
          accounts.set(email, account)
        }
        const target = account.wallet
        // Le portefeuille d'un autre compte ne se verse jamais : seul celui d'un appareil non connecté rejoint le compte.
        const owned = from !== undefined && [...accounts.values()].some((a) => a.wallet === from)
        // Déjà versé dans un compte : on ne le redirige jamais, ses paiements tardifs restent à ce compte-là.
        if (from && from !== target && !owned && !merged.has(from)) {
          merged.set(from, target)
          const source = wallets.get(from)
          if (source) {
            const into = wallets.get(target) ?? { credits: 0, unlocks: [], since: t }
            wallets.set(target, into)
            into.credits += source.credits
            for (const key of source.unlocks) if (!into.unlocks.includes(key)) into.unlocks.push(key)
            wallets.delete(from)
            // Un remboursement d'un achat fait avant la connexion doit reprendre les crédits là où ils sont maintenant.
            for (const g of grants.values()) if (g.wallet === from) g.wallet = target
            record({ at: t, wallet: target, kind: 'merge', delta: source.credits, ref: from })
          }
        }
        for (const [hash, s] of sessions) if (t - s.at > SESSION_TTL) sessions.delete(hash)
        sessions.set(tokenHash, { email, at: t })
        const mine = [...sessions].filter(([, s]) => s.email === email).sort((a, b) => a[1].at - b[1].at)
        for (const [hash] of mine.slice(0, Math.max(0, mine.length - SESSIONS_PER_ACCOUNT))) sessions.delete(hash)
        await persistOrUndo(before)
        return { wallet: target }
      }),

    logout: (tokenHash) =>
      serial(async () => {
        if (!sessions.has(tokenHash)) return
        const before = serialize()
        sessions.delete(tokenHash)
        await persistOrUndo(before)
      }),
  }
}
