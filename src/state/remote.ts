import { create } from 'zustand'
import type { Category, Prefs, Store } from '../core/model'
import { isStoreUrl } from '../core/stores'
import { parseWishes } from '../core/wishes'
import { stateQuery, useWorkspace } from './workspace'

export interface LiveOffer {
  store: Store
  title: string
  price: number | null
  url: string
  note: string
}

type Search = { state: 'loading' } | { state: 'done'; offers: LiveOffer[] } | { state: 'error'; message: string }

interface Remote {
  /** Claude est-il branché sur le serveur ? `undefined` tant qu'on ne sait pas. */
  ai: boolean | undefined
  busy: boolean
  messages: { role: 'user' | 'assistant'; text: string }[]
  searches: Record<string, Search>
  check(): Promise<void>
  ask(text: string): Promise<void>
  search(itemId: string, stores: Store[]): Promise<void>
}

const LOST = 'Pas de réponse du serveur. Vérifie ta connexion et réessaie.'

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null
  if (!response.ok || !data) throw new Error(data?.error ?? LOST)
  return data
}

const says = (error: unknown) => (error instanceof TypeError ? LOST : error instanceof Error ? error.message : LOST)

export const searchKey = (itemId: string, stores: Store[]) => `${itemId}|${[...stores].sort().join()}`

export const useRemote = create<Remote>()((set, get) => {
  const say = (role: 'user' | 'assistant', text: string) => set((s) => ({ messages: [...s.messages, { role, text }].slice(-20) }))

  /** Sans Claude : on comprend les mots simples, et on le dit. */
  const askLocally = (text: string, why?: string) => {
    const { prefs, caps, understood } = parseWishes(text)
    if (understood.length) {
      useWorkspace.getState().applyAdvice({ prefs, parts: [], gear: [] })
      for (const [category, cap] of Object.entries(caps) as [Category, number][]) useWorkspace.getState().askFor(category, cap)
      say('assistant', `${why ? `${why} ` : ''}J’ai compris : ${understood.join(', ')}.`)
    } else {
      say('assistant', `${why ? `${why} ` : ''}Je n’ai reconnu aucun réglage. Essaie par exemple « blanc, Nvidia, 1500 €, silencieux ».`)
    }
  }

  return {
    ai: undefined,
    busy: false,
    messages: [],
    searches: {},

    check: async () => {
      try {
        const response = await fetch('/api/status')
        const data = response.ok ? ((await response.json()) as { ai?: boolean }) : {}
        set({ ai: data.ai === true })
      } catch {
        set({ ai: false })
      }
    },

    ask: async (raw) => {
      const text = raw.trim().slice(0, 600)
      if (!text || get().busy) return
      const history = get().messages.slice(-8)
      say('user', text)
      if (!get().ai) return askLocally(text)
      set({ busy: true })
      try {
        const advice = await post<{ reply: string; prefs: Partial<Prefs>; parts: string[]; gear: string[] }>('/api/advisor', { message: text, history, state: stateQuery() })
        useWorkspace.getState().applyAdvice(advice)
        say('assistant', advice.reply)
      } catch (error) {
        askLocally(text, says(error))
      } finally {
        set({ busy: false })
      }
    },

    search: async (itemId, stores) => {
      const key = searchKey(itemId, stores)
      const put = (value: Search) => set((s) => ({ searches: { ...s.searches, [key]: value } }))
      if (get().searches[key]?.state === 'loading') return
      put({ state: 'loading' })
      try {
        const { offers } = await post<{ offers: LiveOffer[] }>('/api/offers', { id: itemId, stores })
        put({ state: 'done', offers: offers.filter((o) => isStoreUrl(o.store, o.url)) })
      } catch (error) {
        put({ state: 'error', message: says(error) })
      }
    },
  }
})
