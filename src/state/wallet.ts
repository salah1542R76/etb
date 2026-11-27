import { create } from 'zustand'
import { creditsText, type Section } from '../core/credits'
import { REFERRAL, REFERRAL_CODE, type ReferralState } from '../core/referral'

export type PayMode = 'test' | 'live'

/** Le parrainage du compte connecté, tel que le serveur le compte. */
export interface Referral {
  link: string
  invited: number
  rewards: { at: number; state: ReferralState; credits: number }[]
  mine: ReferralState | undefined
  referrer: number
  referee: number
}

export interface Wallet {
  /** Le serveur a répondu (ou on a renoncé à l'attendre). Avant : tout reste ouvert, pour ne pas clignoter. */
  ready: boolean
  /** Le site fait-il payer ? Faux sans Stripe côté serveur, dans l'aperçu statique, ou si le serveur ne répond pas. */
  paywall: boolean
  mode: PayMode | false
  credits: number
  /** Clés de déblocage, `section:empreinte`. */
  unlocks: string[]
  busy: boolean
  /** Dernier message à dire à la personne, dans le panneau des crédits. */
  note: string
  panel: boolean
  /** Code de récupération (le jeton), quand cet appareil en a un. */
  code: string | undefined
  /** Code du portefeuille que cet appareil avait avant une restauration, pour pouvoir y revenir. */
  previous: string | undefined
  /** Le serveur sait envoyer des codes de connexion par e-mail. */
  login: boolean
  /** La fonction « Renoncer au contrat » marche-t-elle sur ce serveur ? */
  withdraw: boolean
  /** E-mail du compte connecté sur cet appareil. */
  email: string | undefined
  /** Compte de test : tout est débloqué sans dépenser. */
  admin: boolean
  load(): Promise<void>
  /** Demande un code de connexion pour cet e-mail. `true` quand il est parti. */
  requestCode(email: string): Promise<boolean>
  /** Se connecte avec le code reçu. Les crédits de cet appareil rejoignent le compte. */
  verifyCode(email: string, code: string): Promise<boolean>
  logout(): Promise<void>
  open(panel: boolean): void
  buy(pack: string, back: string): Promise<void>
  unlock(keys: Partial<Record<Section, string>>): Promise<boolean>
  /** `true` quand le serveur a répondu à propos de cet achat (crédité ou non), `false` s'il faut réessayer plus tard. */
  confirm(session: string): Promise<boolean>
  /** Regarde, sans rien changer, combien de crédits a le portefeuille de ce code. */
  peek(code: string): Promise<number | undefined>
  restore(code: string): Promise<boolean>
  /**
   * Montage en 3D : le serveur débite une seule fois par `launchId` et débloque le PC de cette config.
   * Renvoie le reçu (empreinte payée), ou `undefined` (crédits manquants : le panneau s'ouvre avec le message).
   */
  /** `'autre'` : ce lancement appartient à un autre portefeuille (409), il faut un nouvel identifiant. */
  startAssembly(launchId: string, print: string): Promise<{ print: string; paid: number; admin: boolean } | 'autre' | undefined>
  // --- Parrainage (début) ---
  /** Code de parrainage gardé depuis un lien d'invitation, jusqu'à la première connexion. */
  invite: string | undefined
  referral: Referral | undefined
  loadReferral(): Promise<void>
  // --- Parrainage (fin) ---
}

const KEY = 'etabli.portefeuille'
const TOKEN = /^[A-Za-z0-9_-]{32,64}$/
const LOST = 'Pas de réponse du serveur. Vérifie ta connexion et réessaie.'

interface Snapshot {
  payments?: unknown
  exists?: unknown
  credits?: unknown
  unlocks?: unknown
  error?: unknown
  need?: unknown
  url?: unknown
  credited?: unknown
  pending?: unknown
  rejected?: unknown
  login?: unknown
  withdraw?: unknown
  email?: unknown
  admin?: unknown
  token?: unknown
  print?: unknown
  paid?: unknown
  parrain?: unknown
  link?: unknown
  invited?: unknown
  rewards?: unknown
  mine?: unknown
  referrer?: unknown
  referee?: unknown
}

async function call(path: string, token: string | undefined, body?: unknown, extra: Record<string, string> = {}): Promise<{ ok: boolean; status: number; data: Snapshot }> {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { 'x-wallet': token } : {}), ...extra },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    // Une requête qui ne répond jamais ne doit pas laisser le site dans l'incertitude.
    signal: AbortSignal.timeout(6000),
  })
  const parsed: unknown = await response.json().catch(() => null)
  const data = parsed && typeof parsed === 'object' ? (parsed as Snapshot) : {}
  return { ok: response.ok, status: response.status, data }
}

const says = (error: unknown) => (error instanceof TypeError ? LOST : error instanceof Error ? error.message : LOST)

const newToken = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const toast = (text: string) => window.dispatchEvent(new CustomEvent('etabli:note', { detail: text }))

// --- Parrainage (début) ---
const INVITE = 'etabli.parrain'
const DEVICE = 'etabli.appareil'
const STATES: readonly ReferralState[] = ['pending', 'earned', 'revoked', 'refused']
const isState = (v: unknown): v is ReferralState => STATES.includes(v as ReferralState)

/** Ce que le serveur a fait du lien d'invitation à la connexion. */
const INVITE_NOTE: Record<string, string> = {
  ok: `Parrainage noté : ton premier achat te donnera ${creditsText(REFERRAL.referee)} de plus.`,
  soi: 'Ce lien de parrainage vient de ton propre compte ou de cet appareil : il ne compte pas.',
  compte: 'Ce compte existait déjà : le parrainage ne vaut que pour un nouveau compte.',
  client: 'Tu avais déjà acheté des crédits sur cet appareil : le parrainage ne vaut que pour un nouveau client.',
  inconnu: 'Ce lien de parrainage n’existe pas. Tu es connecté, sans parrainage.',
}

/** Le code du lien d'invitation (`?parrain=`), lu avant que l'adresse soit réécrite, gardé jusqu'à la première connexion. */
function rememberInvite(): string | undefined {
  try {
    const code = new URLSearchParams(window.location.search).get('parrain')?.trim().toLowerCase()
    if (code && REFERRAL_CODE.test(code)) localStorage.setItem(INVITE, code)
    const saved = localStorage.getItem(INVITE) ?? undefined
    return saved && REFERRAL_CODE.test(saved) ? saved : undefined
  } catch {
    // Pas de fenêtre (tests) ou stockage refusé : pas de parrainage sur cet appareil.
    return undefined
  }
}

function readReferral(data: Snapshot): Referral | undefined {
  if (typeof data.link !== 'string' || !data.link.startsWith('http') || typeof data.invited !== 'number' || !Array.isArray(data.rewards)) return undefined
  const rewards = data.rewards.flatMap((r: unknown) => {
    const x = (r ?? {}) as { at?: unknown; state?: unknown; credits?: unknown }
    return typeof x.at === 'number' && isState(x.state) && typeof x.credits === 'number' ? [{ at: x.at, state: x.state, credits: x.credits }] : []
  })
  return {
    link: data.link,
    invited: data.invited,
    rewards,
    mine: isState(data.mine) ? data.mine : undefined,
    referrer: typeof data.referrer === 'number' ? data.referrer : REFERRAL.referrer,
    referee: typeof data.referee === 'number' ? data.referee : REFERRAL.referee,
  }
}
// --- Parrainage (fin) ---

/**
 * Le portefeuille du navigateur : un jeton secret gardé sur l'appareil (le serveur n'en connaît que l'empreinte),
 * les crédits et les déblocages tels que le serveur les compte. Rien ici ne décide d'un prix ni d'un solde.
 */
export function createWallet(retryMs = 1500) {
  /** Gardé en mémoire quand le navigateur refuse le stockage (navigation privée). */
  let memory: string | undefined

  const stored = (): string | undefined => {
    try {
      const saved = localStorage.getItem(KEY)
      if (saved && TOKEN.test(saved)) return saved
    } catch {
      // Stockage refusé : on se rabat sur la mémoire.
    }
    return memory && TOKEN.test(memory) ? memory : undefined
  }
  /** Garde le jeton et vérifie qu'on le retrouvera : sans cela, partir payer ferait perdre les crédits. */
  const keep = (token: string): boolean => {
    memory = token
    try {
      localStorage.setItem(KEY, token)
      return localStorage.getItem(KEY) === token
    } catch {
      return false
    }
  }

  // --- Parrainage (début) ---
  let deviceMemory: string | undefined
  /** Identifiant de l'appareil, gardé même après déconnexion : le serveur refuse qu'un parrain se parraine depuis lui. */
  const device = (): string => {
    try {
      const saved = localStorage.getItem(DEVICE)
      if (saved && TOKEN.test(saved)) return saved
      deviceMemory ??= newToken()
      localStorage.setItem(DEVICE, deviceMemory)
    } catch {
      deviceMemory ??= newToken()
    }
    return deviceMemory
  }
  const forgetInvite = () => {
    try {
      localStorage.removeItem(INVITE)
    } catch {
      // Rien à effacer si le stockage est refusé.
    }
  }
  const invite = rememberInvite()
  // --- Parrainage (fin) ---

  /** Oublie le jeton de cet appareil (déconnexion). */
  const drop = () => {
    memory = undefined
    try {
      localStorage.removeItem(KEY)
    } catch {
      // Rien à effacer si le stockage est refusé.
    }
  }

  return create<Wallet>()((set, get) => {
    const adopt = (data: Snapshot) =>
      set({ credits: typeof data.credits === 'number' ? data.credits : get().credits, unlocks: Array.isArray(data.unlocks) ? data.unlocks.filter((u): u is string => typeof u === 'string') : get().unlocks })
    const account = (data: Snapshot) => set({ login: data.login === true, withdraw: data.withdraw === true, email: typeof data.email === 'string' ? data.email : undefined, admin: data.admin === true })

    /** Fait une action qui parle au serveur : une seule à la fois, et la panne se dit en clair. */
    async function working<T>(job: () => Promise<T>, fallback: T): Promise<T> {
      if (get().busy) return fallback
      set({ busy: true, note: '' })
      try {
        return await job()
      } catch (error) {
        set({ note: says(error) })
        return fallback
      } finally {
        set({ busy: false })
      }
    }

    return {
      ready: false,
      paywall: false,
      mode: false,
      credits: 0,
      unlocks: [],
      busy: false,
      note: '',
      panel: false,
      code: undefined,
      previous: undefined,
      login: false,
      withdraw: false,
      email: undefined,
      admin: false,
      invite,
      referral: undefined,

      loadReferral: async () => {
        if (!get().email) return
        try {
          const { ok, data } = await call('/api/parrainage', stored(), undefined, { 'x-appareil': device() })
          set({ referral: ok ? readReferral(data) : undefined })
        } catch {
          // Le panneau dit simplement que le parrainage n'a pas pu être chargé.
          set({ referral: undefined })
        }
      },

      requestCode: (email) =>
        working(async () => {
          const { ok, data } = await call('/api/auth/start', undefined, { email })
          set({ note: ok ? `Code envoyé à ${email.trim()}. Regarde aussi dans les indésirables.` : typeof data.error === 'string' ? data.error : LOST })
          return ok
        }, false),

      verifyCode: (email, code) =>
        working(async () => {
          const { ok, data } = await call('/api/auth/verify', stored(), { email, code, parrain: get().invite, appareil: device() })
          if (!ok || typeof data.token !== 'string' || !TOKEN.test(data.token)) {
            set({ note: typeof data.error === 'string' ? data.error : LOST })
            return false
          }
          if (!keep(data.token)) set({ note: 'Connecté, mais ton navigateur refuse de garder la connexion (navigation privée ?). Elle sera perdue en fermant la page.' })
          else set({ note: '' })
          set({ code: data.token, previous: undefined })
          adopt(data)
          account(data)
          // Le parrainage ne vaut qu'à la première connexion : le code d'invitation est oublié quoi qu'il arrive.
          if (get().invite) {
            forgetInvite()
            const said = typeof data.parrain === 'string' ? INVITE_NOTE[data.parrain] : undefined
            set({ invite: undefined, ...(said ? { note: said } : {}) })
          }
          return true
        }, false),

      logout: () =>
        working(async () => {
          const { ok, data } = await call('/api/auth/logout', stored(), {})
          // Le serveur garde la session tant qu'il n'a pas enregistré la déconnexion : l'appareil la garde aussi.
          if (!ok) {
            set({ note: typeof data.error === 'string' ? data.error : LOST })
            return
          }
          drop()
          set({ email: undefined, admin: false, code: undefined, previous: undefined, credits: 0, unlocks: [], referral: undefined, note: 'Déconnecté. Tes crédits restent sur ton compte.' })
        }, undefined),

      load: async () => {
        const token = stored()
        const attempt = () => call('/api/wallet', token).catch(() => undefined)
        let answer = await attempt()
        // Un serveur qui bafouille (erreur 5xx, trop de demandes) mérite un deuxième essai avant de rouvrir le site.
        if (answer && !answer.ok && (answer.status >= 500 || answer.status === 429)) {
          await new Promise((resolve) => setTimeout(resolve, retryMs))
          answer = await attempt()
        }
        // Pas de serveur du tout (aperçu statique, hors ligne) : le site reste ouvert.
        if (answer?.ok && (answer.data.payments === 'test' || answer.data.payments === 'live')) {
          set({ ready: true, paywall: true, mode: answer.data.payments, code: token })
          adopt(answer.data)
          account(answer.data)
          return
        }
        // Une panne passagère après un premier chargement ne rouvre pas le site : le verrou reste.
        set({ ready: true, ...(get().paywall ? {} : { paywall: false, mode: false }) })
      },

      open: (panel) => set({ panel, ...(panel ? {} : { note: '' }) }),

      buy: (pack, back) =>
        working(async () => {
          // Stripe refuse de s'afficher dans un cadre, et un cadre ne partage pas toujours son stockage avec l'onglet de retour.
          if (window.self !== window.top) {
            set({ note: 'Pour acheter, ouvre Établi dans sa propre page : la page de paiement ne marche pas dans un cadre.' })
            return
          }
          const token = stored() ?? newToken()
          if (!keep(token)) {
            set({ note: 'Ton navigateur refuse de garder ton portefeuille (navigation privée ?). Ouvre le site dans une fenêtre normale pour acheter, sinon tes crédits seraient perdus.' })
            return
          }
          set({ code: token })
          const { ok, data } = await call('/api/checkout', token, { pack, back })
          const url = typeof data.url === 'string' ? data.url : ''
          if (!ok) {
            set({ note: typeof data.error === 'string' ? data.error : LOST })
            return
          }
          if (!url.startsWith('https://checkout.stripe.com/')) {
            set({ note: 'Le paiement a renvoyé une adresse inattendue. Rien n’a été débité.' })
            return
          }
          window.location.assign(url)
        }, undefined),

      unlock: (keys) =>
        working(async () => {
          const { ok, status, data } = await call('/api/wallet/unlock', stored() ?? newToken(), { keys })
          if (ok) {
            adopt(data)
            return true
          }
          if (status === 402) {
            adopt(data)
            set({ panel: true, note: typeof data.error === 'string' ? data.error : 'Il te manque des crédits.' })
          } else set({ note: typeof data.error === 'string' ? data.error : LOST })
          return false
        }, false),

      confirm: (session) =>
        working(async () => {
          const { ok, status, data } = await call('/api/credits/confirm', stored(), { session })
          if (!ok) {
            set({ note: typeof data.error === 'string' ? data.error : LOST })
            // Un achat inconnu ne changera pas en réessayant, une panne ou un plafond oui.
            return status === 404 || status === 400
          }
          adopt(data)
          if (typeof data.credited === 'number' && data.credited > 0) {
            const text = `Merci ! ${creditsText(data.credited)} ajoutés.`
            set({ note: text })
            toast(text)
          } else if (data.rejected === true) set({ note: 'Ton paiement est bien arrivé, mais il n’a pas pu être crédité automatiquement. Garde ton reçu Stripe et contacte le site.' })
          else if (data.pending === true) set({ note: 'Paiement en cours de validation par ta banque. Les crédits arrivent dès qu’il est confirmé.' })
          return true
        }, false),

      peek: (raw) =>
        working(async () => {
          const code = raw.trim()
          if (!TOKEN.test(code)) {
            set({ note: 'Ce code n’est pas valable.' })
            return undefined
          }
          const { ok, data } = await call('/api/wallet', code)
          if (!ok || data.exists !== true || typeof data.credits !== 'number') {
            set({ note: 'Aucun portefeuille avec ce code.' })
            return undefined
          }
          return data.credits
        }, undefined),

      // --- Montage en 3D (début) ---
      startAssembly: (launchId, print) =>
        working(async () => {
          const { ok, status, data } = await call('/api/assembly/start', stored() ?? newToken(), { launchId, print })
          if (ok && typeof data.print === 'string') {
            adopt(data)
            return { print: data.print, paid: typeof data.paid === 'number' ? data.paid : 0, admin: data.admin === true }
          }
          if (status === 402) {
            adopt(data)
            set({ panel: true, note: typeof data.error === 'string' ? data.error : 'Il te manque des crédits.' })
          } else set({ note: typeof data.error === 'string' ? data.error : LOST })
          return status === 409 ? 'autre' : undefined
        }, undefined),
      // --- Montage en 3D (fin) ---

      restore: (raw) =>
        working(async () => {
          const code = raw.trim()
          if (!TOKEN.test(code)) {
            set({ note: 'Ce code n’est pas valable.' })
            return false
          }
          const { ok, data } = await call('/api/wallet', code)
          if (!ok || data.exists !== true) {
            set({ note: 'Aucun portefeuille avec ce code.' })
            return false
          }
          if (!keep(code)) {
            set({ note: 'Ton navigateur refuse de garder ce portefeuille. Ouvre le site dans une fenêtre normale.' })
            return false
          }
          set({ previous: get().code && get().code !== code ? get().code : get().previous, code })
          adopt(data)
          set({ note: 'Portefeuille retrouvé.' })
          return true
        }, false),
    }
  })
}

export const useWallet = createWallet()
