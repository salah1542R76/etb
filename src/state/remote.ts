import { create } from 'zustand'
import { judge } from '../core/aipick'
import { compose } from '../core/composer'
import { euros } from '../core/money'
import { SAMPLE, SECTION_OF, fingerprint, keyOf, type Section } from '../core/credits'
import { isCategory, type Category, type Prefs, type Store } from '../core/model'
import { isStoreUrl } from '../core/stores'
import { lang, t } from '../i18n'
import { blend, parseWishes } from '../core/wishes'
import { usePlay } from './play'
import { useWallet } from './wallet'
import { stateQuery, useWorkspace } from './workspace'

/** Une offre vérifiée par le serveur (server/prices). */
export interface TodayOffer {
  store: Store
  title: string
  price: number | null
  url: string
  availability: 'en_stock' | 'rupture' | 'inconnue'
  source: string
  checkedAt: string
}

export interface TodayCheck {
  checkedAt: string
  offers: TodayOffer[]
  best: string | null
  sources: { id: string; label: string; status: 'ok' | 'panne' | 'delai'; offers: number }[]
}

type PriceState = { state: 'loading' } | { state: 'done'; result: TodayCheck } | { state: 'error'; message: string }

export interface Said {
  role: 'user' | 'assistant'
  text: string
  /** Réponse locale : ce qui a été compris, et ce qui ne peut pas être suivi. */
  understood?: string[]
  missed?: string[]
  /** Pourquoi on répond sans Claude, quand il n'a pas répondu. */
  lead?: string
}

/** Demandes que le comprend-tout local sait lire, pour donner des idées. */
export const EXAMPLES_FR = [
  'MSI blanc, RTX 5070, 1200 €',
  'plus de mémoire, pas plus cher',
  'CS2 en 240 Hz, pas de RGB',
  'garde la carte graphique, passe en blanc',
  'boîtier Lian Li silencieux',
  'Ryzen 7 9800X3D et 32 Go de RAM',
  'clavier mécanique, ajoute une webcam',
  'souris Logitech sans fil à moins de 60 €',
  'entre 800 et 1000 €, pas de Nvidia',
  '+200 € et une carte graphique plus puissante',
]

/** Les mêmes idées en anglais : la couche anglaise de wishes.ts les comprend (vérifié par les tests). */
export const EXAMPLES_EN = [
  'white MSI, RTX 5070, 1200 euros',
  'more RAM, not more expensive',
  'CS2 at 240 Hz, no RGB',
  'keep the graphics card, switch to white',
  'quiet Lian Li case',
  'Ryzen 7 9800X3D and 32 GB of RAM',
  'mechanical keyboard, add a webcam',
  'wireless Logitech mouse under 60 euros',
  'between 800 and 1000 euros, no Nvidia',
  '+200 euros and a more powerful graphics card',
]

export const EXAMPLES = () => (lang() === 'en' ? EXAMPLES_EN : EXAMPLES_FR)

interface Remote {
  /** Claude est-il branché sur le serveur ? `undefined` tant qu'on ne sait pas. */
  ai: boolean | undefined
  /** Le chat gratuit (Workers AI) est-il branché ? */
  chat: boolean
  busy: boolean
  messages: Said[]
  /** Noms des sources de prix du jour branchées ; vide : aucune ; `undefined` tant qu'on ne sait pas. */
  prices: string[] | undefined
  checks: Record<string, PriceState>
  check(): Promise<void>
  ask(text: string): Promise<void>
  checkPrices(itemId: string, stores: Store[]): Promise<void>
  checkAll(itemIds: string[], stores: Store[]): Promise<void>
  /** Résultat de « l'IA choisit ». `at` : la config à laquelle il se rapporte, pour ne pas l'afficher sur une autre. */
  picked: { text: string; at: string } | undefined
  picking: boolean
  aiPick(): Promise<void>
}

/** La config sans l'étape affichée : changer d'écran ne change pas la config. */
export const configKey = () => {
  const q = new URLSearchParams(stateQuery())
  q.delete('v')
  return q.toString()
}

async function post<T>(path: string, body: unknown): Promise<T> {
  // x-lang : le serveur répond (erreurs, IA) dans la langue de l'interface.
  const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-lang': lang() }, body: JSON.stringify(body) })
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (!response.ok || !data) throw new Error(data?.error ?? t('net.lost'))
  return data
}

const says = (error: unknown) => (error instanceof TypeError ? t('net.lost') : error instanceof Error ? error.message : t('net.lost'))

export const priceKey = (itemId: string, stores: Store[]) => `${itemId}|${[...stores].sort().join()}`

/** Le serveur filtre déjà ; on refiltre ici, un lien affiché doit toujours mener chez le magasin annoncé. */
export const trustCheck = (result: TodayCheck): TodayCheck => {
  const offers = result.offers.filter((o) => isStoreUrl(o.store, o.url))
  return { ...result, offers, best: offers.some((o) => o.url === result.best) ? result.best : null }
}

export const useRemote = create<Remote>()((set, get) => {
  const say = (role: Said['role'], text: string, extra: Omit<Said, 'role' | 'text'> = {}) => set((s) => ({ messages: [...s.messages, { role, text, ...extra }].slice(-20) }))

  /** Sans Claude : on comprend les phrases courantes, et on montre ce qui a été compris ou non. */
  const askLocally = (text: string, why?: string, answer?: { reply: string; command: string }) => {
    const before = useWorkspace.getState()
    const wallet = useWallet.getState()
    // Même règle que l'aperçu (useReveal) : un article masqué ne sert pas de point de départ à la réponse, et n'est jamais posé.
    const open = (section: Section) => !(wallet.paywall && wallet.ready) || wallet.admin || wallet.unlocks.includes(keyOf(section, fingerprint(before.prefs, section)))
    const now = {
      prefs: before.prefs,
      build: before.build,
      gear: before.gear,
      categories: before.categories,
      seen: (slot: Parameters<NonNullable<NonNullable<Parameters<typeof parseWishes>[1]>['seen']>>[0]) => {
        const section = isCategory(slot) ? SECTION_OF[slot] : 'pc'
        return open(section) || (SAMPLE[section] as readonly string[]).includes(slot)
      },
    }
    // Avec l'IA, on applique sa reformulation ; si le site n'y reconnaît rien, la phrase d'origine. Une simple question (rien à changer) n'applique rien.
    let wishes = parseWishes(answer ? answer.command : text, now)
    if (answer?.command && !wishes.understood.length) wishes = parseWishes(text, now)
    const { prefs, caps, understood, missed, parts, gear, add, drop, reset, game } = wishes
    if (understood.length) {
      if (reset) before.restart()
      const on = (category: Category) => useWorkspace.getState().categories.includes(category)
      for (const category of add) if (!on(category)) useWorkspace.getState().toggleCategory(category)
      for (const category of drop) if (on(category)) useWorkspace.getState().toggleCategory(category)
      const after = useWorkspace.getState()
      after.applyAdvice({ prefs: blend(after.prefs, prefs), parts, gear })
      for (const [category, cap] of Object.entries(caps) as [Category, number][]) useWorkspace.getState().askFor(category, cap)
      if (game) usePlay.getState().pick(game)
    }
    // Un budget impossible se dit, avec le vrai total de la config la moins chère trouvée.
    const made = useWorkspace.getState().build
    const short = prefs.budget !== undefined && made.missing > 0 ? ` ${t('asst.tooLow', { n: prefs.budget, total: Math.ceil(made.total) })}` : ''
    if (answer) {
      const unmet = missed.length ? ` ${t('asst.missed', { list: missed.join(', ') })}` : ''
      // L'IA ne doit jamais annoncer un changement que le site n'a pas fait.
      const reply = answer.command && !understood.length ? t('asst.nothingChanged') : answer.reply
      say('assistant', `${reply}${unmet}${short}`, { understood, missed, lead: `${reply}${short}` })
      return
    }
    const lead = why ? `${why} ` : ''
    const heard = understood.length ? t('asst.heard', { list: understood.join(', ') }) : missed.length ? t('asst.nothingApplicable') : t('asst.nothingRecognized')
    const left = missed.length ? ` ${t('asst.missed', { list: missed.join(', ') })}` : ''
    // Deux idées différentes à chaque fois, pour montrer l'étendue de ce qu'on peut écrire.
    const n = get().messages.length
    const examples = EXAMPLES()
    const tip = understood.length ? '' : ` ${t('asst.tip', { a: examples[n % examples.length]!, b: examples[(n + 3) % examples.length]! })}`
    say('assistant', `${lead}${heard}${left}${short}${tip}`, { understood, missed, lead: short ? `${lead}${short.trim()}` : why })
  }

  return {
    ai: undefined,
    chat: false,
    busy: false,
    messages: [],
    prices: undefined,
    checks: {},
    picked: undefined,
    picking: false,

    aiPick: async () => {
      if (get().picking) return
      set({ picking: true, picked: undefined })
      const done = (text: string) => set({ picked: { text, at: configKey() } })
      try {
        const answer = await post<{ status: string; cpu?: string; gpu?: string }>('/api/compose', { state: stateQuery() })
        if (answer.status === 'sans-choix') return done(t('ai.noChoice'))
        // Vérifié aussi ici : les réglages ont pu changer pendant que l'IA réfléchissait.
        const { prefs } = useWorkspace.getState()
        const verdict = answer.cpu && answer.gpu ? judge(prefs, answer.cpu, answer.gpu) : undefined
        if (!verdict?.ok) return done(t('ai.rejected'))
        const base = compose(prefs)
        const { cpu, gpu } = verdict.build.parts
        const same = cpu.id === base.parts.cpu.id && gpu.id === base.parts.gpu.id
        // Même quand elle confirme le site, les anciennes pièces imposées sont retirées : l'écran montre ce qui est annoncé.
        if (same) useWorkspace.getState().resetParts()
        else useWorkspace.getState().applyPick(cpu.id, gpu.id)
        done(t(same ? 'ai.same' : 'ai.picked', { cpu: `${cpu.brand} ${cpu.name}`, gpu: `${gpu.brand} ${gpu.name}`, total: euros(useWorkspace.getState().build.total), before: euros(base.total) }))
      } catch (error) {
        done(says(error))
      } finally {
        set({ picking: false })
      }
    },

    check: async () => {
      try {
        const response = await fetch('/api/status')
        const data = response.ok ? ((await response.json()) as { ai?: boolean; chat?: boolean; prices?: unknown }) : {}
        const prices = Array.isArray(data.prices) ? data.prices.filter((p): p is string => typeof p === 'string') : []
        set({ ai: data.ai === true, chat: data.chat === true, prices })
      } catch {
        set({ ai: false, prices: [] })
      }
    },

    ask: async (raw) => {
      const text = raw.trim().slice(0, 600)
      if (!text || get().busy) return
      const history = get().messages.slice(-8)
      say('user', text)
      if (!get().ai && !get().chat) return askLocally(text)
      set({ busy: true })
      try {
        if (!get().ai) {
          const answer = await post<{ reply: string; command: string }>('/api/chat', { message: text, history: history.map((h) => ({ role: h.role, text: h.text.slice(0, 1500) })) })
          return askLocally(text, undefined, answer)
        }
        const advice = await post<{ reply: string; prefs: Partial<Prefs>; parts: string[]; gear: string[] }>('/api/advisor', { message: text, history, state: stateQuery() })
        useWorkspace.getState().applyAdvice(advice)
        say('assistant', advice.reply)
      } catch (error) {
        askLocally(text, says(error))
      } finally {
        set({ busy: false })
      }
    },

    checkPrices: async (itemId, stores) => {
      const key = priceKey(itemId, stores)
      const put = (value: PriceState) => set((s) => ({ checks: { ...s.checks, [key]: value } }))
      if (get().checks[key]?.state === 'loading') return
      put({ state: 'loading' })
      try {
        put({ state: 'done', result: trustCheck(await post<TodayCheck>('/api/prices', { id: itemId, stores })) })
      } catch (error) {
        put({ state: 'error', message: says(error) })
      }
    },

    checkAll: async (itemIds, stores) => {
      // Deux à la fois : le serveur compte chaque article, inutile de tout lancer d'un coup.
      const queue = [...itemIds]
      const worker = async () => {
        for (let id = queue.shift(); id; id = queue.shift()) await get().checkPrices(id, stores)
      }
      await Promise.all([worker(), worker()])
    },
  }
})
