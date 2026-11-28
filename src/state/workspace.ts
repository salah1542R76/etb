import { pickKey, pinsWith, type AiChoice } from '../core/aipick'

import { create } from 'zustand'
import { customise, pin } from '../core/composer'
import { findGear } from '../core/gear'
import { composeGear, type GearBuild } from '../core/gearpicker'
import { KINDS, isKind, type Build, type Category, type Kind, type Prefs, type Store } from '../core/model'
import { findPart } from '../core/parts'
import { DEFAULT_STATE, decodeState, encodeState, type SharedState, type Step } from '../core/share'

/** Ce que la caméra regarde. `null` : vue d'ensemble, `pc` : la tour ouverte. */
export type Focus = null | 'pc' | Kind | Category
export type Glow = 'ivoire' | 'glacier' | 'rose' | 'arc'

interface Derived {
  build: Build
  gear: GearBuild
}

interface View {
  focus: Focus
  hover: Focus
  exploded: boolean
  night: boolean
  glow: Glow
  /** Visite guidée en cours. */
  touring: boolean
  /** Place prise par le panneau, en pixels. */
  insets: { left: number; bottom: number }
}

interface Actions {
  setStep(step: Step): void
  setPrefs(patch: Partial<Prefs>): void
  setPart(id: string): void
  resetParts(): void
  setGear(id: string): void
  toggleCategory(category: Category): void
  setCap(category: Category, cap: number | undefined): void
  /** Veut cet accessoire, sous ce prix. */
  askFor(category: Category, cap: number): void
  setStore(itemId: string, store: Store): void
  /** Déjà à toi : modèle du catalogue ou pièce générique, `undefined` pour l'enlever. */
  setOwned(key: Kind | Category, id: string | undefined): void
  applyAdvice(advice: { prefs: Partial<Prefs>; parts: string[]; gear: string[] }): void
  look(focus: Focus): void
  /** Clic dans la scène : va à l'étape qui explique l'objet. */
  visit(focus: Exclude<Focus, null>): void
  point(hover: Focus): void
  setView(patch: Partial<View>): void
  restart(): void
  applyPreset(prefs: Partial<Prefs>): void
  /** Le choix de l'IA pour la config d'empreinte `print`. Ni dans l'adresse ni dans « Annuler » : il suit les réglages. */
  setAiPick(print: string, pick: AiChoice): void
  setInsets(insets: { left: number; bottom: number }): void
  undo(): void
  redo(): void
}

/** Choix passés et annulés, sans les étapes. */
interface Past {
  past: SharedState[]
  future: SharedState[]
}

export type Workspace = SharedState & Derived & View & Past & Actions & { aiPicks: AiPicks }

/** Les choix de l'IA déjà reçus, par empreinte de config : gardés sur l'appareil pour ne pas la redemander. */
export type AiPicks = Record<string, AiChoice>
const PICKS = 'etabli.ia'
const PICKS_KEPT = 30

function savedPicks(): AiPicks {
  try {
    const data: unknown = JSON.parse(window.localStorage.getItem(PICKS) ?? '{}')
    return data && typeof data === 'object' ? (data as AiPicks) : {}
  } catch {
    return {}
  }
}

/** Les pièces imposées, choix de l'IA de cette config compris. */
const pinsOf = (s: SharedState, picks: AiPicks) => pinsWith(s.prefs, s.custom, s.choice, picks[pickKey(s.prefs)])

const derive = (s: SharedState, picks: AiPicks): Derived => ({
  build: customise(s.prefs, pinsOf(s, picks), s.choice),
  gear: composeGear(s.prefs, { categories: s.categories, caps: s.caps, custom: s.gearCustom, choice: s.choice }),
})

const SAVED = 'etabli.etat'

function firstState(): SharedState {
  if (typeof window === 'undefined') return DEFAULT_STATE
  let saved: string | null = null
  try {
    saved = window.localStorage.getItem(SAVED)
  } catch {
    // Navigation privée : rien de gardé.
  }
  return startState(window.location.search.slice(1), saved)
}

/** La config de départ : l'adresse partagée d'abord, sinon celle gardée sur l'appareil. */
export function startState(query: string, saved: string | null): SharedState {
  // Lien d'invitation : le code de parrainage n'est pas une config, il ne doit pas remplacer celle gardée (le portefeuille le lit).
  const q = new URLSearchParams(query)
  q.delete('parrain')
  query = q.toString()
  // --- appli installée (pwa) : l'icône et les raccourcis ouvrent /?source=…, jamais un lien partagé.
  // La config gardée passe alors avant, l'adresse ne choisit que l'étape.
  if (q.has('source')) return { ...(saved ? decodeState(saved) : DEFAULT_STATE), step: decodeState(query).step }
  // --- fin appli installée
  if (query) return decodeState(query)
  return saved ? { ...decodeState(saved), step: 'besoin' } : DEFAULT_STATE
}

const shared = (s: Workspace): SharedState => ({
  step: s.step,
  prefs: s.prefs,
  custom: s.custom,
  categories: s.categories,
  gearCustom: s.gearCustom,
  caps: s.caps,
  choice: s.choice,
})

/** Réglages qui changent vraiment. */
const changed = (prefs: Prefs, patch: Partial<Prefs>) => (Object.keys(patch) as (keyof Prefs)[]).filter((k) => JSON.stringify(prefs[k]) !== JSON.stringify(patch[k]))

const TOUCHES: Partial<Record<keyof Prefs, Kind[]>> = {
  gpuBrand: ['gpu'],
  cpuBrand: ['cpu'],
  color: ['case', 'gpu', 'cooler', 'board', 'ram'],
  compact: ['case', 'board'],
  wifi: ['board'],
  minRam: ['ram'],
  minStorage: ['ssd'],
  gpuChip: ['gpu'],
}

/** Un réglage qui vise une pièce annule le choix manuel qui le contredirait. */
function withoutConflicts(custom: SharedState['custom'], keys: (keyof Prefs)[], keep: string[] = []): SharedState['custom'] {
  const next = { ...custom }
  for (const key of keys) for (const kind of TOUCHES[key] ?? []) if (!keep.includes(next[kind] ?? '')) delete next[kind]
  return next
}

/** La vue 3D suit l'étape : la tour pour le PC, l'ensemble pour le reste. */
const viewFor = (step: Step): Partial<View> => (step === 'pc' ? { focus: 'pc', exploded: false } : { focus: null, exploded: false })

export const useWorkspace = create<Workspace>()((set, get) => {
  const start = firstState()

  let lastKey = ''
  let lastAt = 0
  /** Les petits pas d'un même curseur comptent pour un seul. */
  const change = (patch: Partial<SharedState>, key = '') =>
    set((s) => {
      const now = Date.now()
      const same = key !== '' && key === lastKey && now - lastAt < 700
      lastKey = key
      lastAt = now
      const before = shared(s)
      const next = { ...before, ...patch }
      return { ...next, ...derive(next, s.aiPicks), past: same ? s.past : [...s.past, before].slice(-60), future: [] }
    })
  const travel = (from: 'past' | 'future') => {
    const s = get()
    const target = from === 'past' ? s.past.at(-1) : s.future[0]
    if (!target) return
    lastKey = ''
    const here = shared(s)
    const next = { ...target, step: s.step }
    set({
      ...next,
      ...derive(next, s.aiPicks),
      past: from === 'past' ? s.past.slice(0, -1) : [...s.past, here],
      future: from === 'past' ? [here, ...s.future] : s.future.slice(1),
    })
  }

  const picks = savedPicks()

  return {
    ...start,
    ...derive(start, picks),
    aiPicks: picks,
    focus: start.step === 'pc' ? 'pc' : null,
    hover: null,
    exploded: false,
    night: false,
    glow: 'ivoire',
    touring: false,
    insets: { left: 0, bottom: 0 },
    past: [],
    future: [],

    // Les pièces déjà à toi sont des faits, pas des goûts : un préréglage ne les efface pas.
    setAiPick: (print, pick) => {
      const aiPicks = Object.fromEntries(Object.entries({ ...get().aiPicks, [print]: pick }).slice(-PICKS_KEPT))
      try {
        window.localStorage.setItem(PICKS, JSON.stringify(aiPicks))
      } catch {
        // Navigation privée ou hors navigateur : le choix vaut pour cette visite.
      }
      set({ aiPicks, ...derive(shared(get()), aiPicks) })
    },
    applyPreset: (patch) => {
      const prefs = { ...get().prefs, ...patch, owned: get().prefs.owned }
      // Une config prête annonce ses images par seconde pour la config du site : l'IA n'y touche pas.
      get().setAiPick(pickKey(prefs), null)
      change({ prefs, custom: {}, choice: {} })
    },
    setInsets: (insets) => {
      const now = get().insets
      if (Math.abs(now.left - insets.left) > 1 || Math.abs(now.bottom - insets.bottom) > 1) set({ insets })
    },
    undo: () => travel('past'),
    redo: () => travel('future'),
    setStep: (step) => set({ step, hover: null, ...viewFor(step) }),
    setPrefs: (patch) => {
      const { prefs, custom } = get()
      const keys = changed(prefs, patch)
      if (keys.length) change({ prefs: { ...prefs, ...patch }, custom: withoutConflicts(custom, keys) }, keys.join() === 'budget' || keys.join() === 'gearBudget' ? keys.join() : '')
    },
    setPart: (id) => {
      const { build, prefs, choice } = get()
      if (findPart(id)) change({ custom: pin(build, prefs, id, choice) })
    },
    resetParts: () => {
      const kept = Object.entries(get().choice).filter(([id]) => !findPart(id))
      change({ custom: {}, choice: Object.fromEntries(kept) })
    },
    setGear: (id) => {
      const item = findGear(id)
      const { categories, gearCustom } = get()
      // Un article trouvé par la recherche peut venir d'une catégorie pas encore cochée.
      if (item) change({ gearCustom: { ...gearCustom, [item.category]: id }, categories: categories.includes(item.category) ? categories : [...categories, item.category] })
    },
    toggleCategory: (category) => {
      const { categories, gearCustom, caps } = get()
      const on = categories.includes(category)
      const drop = <T,>(map: Partial<Record<Category, T>>) => {
        const next = { ...map }
        delete next[category]
        return next
      }
      if (on) change({ categories: categories.filter((c) => c !== category), gearCustom: drop(gearCustom), caps: drop(caps) })
      else change({ categories: [...categories, category] })
    },
    setCap: (category, cap) => {
      const caps = { ...get().caps }
      if (cap === undefined) delete caps[category]
      else caps[category] = cap
      const gearCustom = { ...get().gearCustom }
      delete gearCustom[category]
      change({ caps, gearCustom }, `cap:${category}`)
    },
    askFor: (category, cap) => {
      const { categories } = get()
      if (!categories.includes(category)) change({ categories: [...categories, category] })
      get().setCap(category, cap)
    },
    setStore: (itemId, store) => change({ choice: { ...get().choice, [itemId]: store } }),
    setOwned: (key, id) => {
      const { prefs, custom, gearCustom, caps, categories } = get()
      const owned = { ...prefs.owned }
      if (id) owned[key] = id
      else delete owned[key]
      // Ce qu'on a déjà remplace le choix manuel de sa place ; un accessoire à soi apparaît dans le setup.
      const drop = <T,>(map: Partial<Record<string, T>>) => {
        const next = { ...map }
        delete next[key]
        return next
      }
      change({
        prefs: { ...prefs, owned },
        custom: drop(custom),
        gearCustom: drop(gearCustom),
        caps: drop(caps),
        categories: id && !isKind(key) && !categories.includes(key) ? [...categories, key] : categories,
      })
    },
    applyAdvice: ({ prefs, parts, gear }) => {
      const s = get()
      // Un budget revu à la baisse repart sans les pièces choisies avant : un ancien gros processeur ne reste pas dans un petit PC.
      const custom: typeof s.custom = prefs.budget !== undefined && prefs.budget < s.prefs.budget ? {} : { ...s.custom }
      for (const id of parts) {
        const part = findPart(id)
        if (part) custom[part.kind] = id
      }
      const gearCustom = { ...s.gearCustom }
      let categories = s.categories
      for (const id of gear) {
        const item = findGear(id)
        if (!item) continue
        gearCustom[item.category] = id
        if (!categories.includes(item.category)) categories = [...categories, item.category]
      }
      const free = withoutConflicts(custom, changed(s.prefs, prefs), parts)
      // Une marque nommée ou refusée pour une pièce remplace le choix manuel de cette pièce.
      for (const kind of KINDS) {
        const pinned = findPart(free[kind] ?? '')
        if (pinned && !parts.includes(pinned.id) && (prefs.brands?.[kind]?.length || prefs.avoidBrands?.includes(pinned.brand))) delete free[kind]
      }
      change({ prefs: { ...s.prefs, ...prefs }, custom: free, gearCustom, categories })
    },

    look: (focus) => set({ focus, hover: null }),
    visit: (focus) => {
      const { step } = get()
      const part = focus === 'pc' || isPartFocus(focus)
      const goal: Step = step === '3d' || step === 'besoin' || step === 'achat' ? '3d' : part ? 'pc' : 'setup'
      set({ step: goal, focus, hover: null, exploded: part && get().exploded })
    },
    point: (hover) => {
      if (get().hover !== hover) set({ hover })
    },
    setView: (patch) => {
      // La visite guidée se passe dans l'étape Visite.
      if (patch.touring && get().step !== '3d') set({ ...patch, step: '3d', focus: null, exploded: false })
      else set(patch)
    },
    restart: () => change({ ...DEFAULT_STATE, step: get().step }),
  }
})

export const shareLink = (): string => {
  const s = useWorkspace.getState()
  // Le lien emporte le choix de l'IA : qui l'ouvre voit le même PC.
  const query = encodeState({ ...shared(s), custom: pinsOf(shared(s), s.aiPicks) })
  return `${window.location.origin}${window.location.pathname}${query ? `?${query}` : ''}`
}

export const stateQuery = (): string => encodeState(shared(useWorkspace.getState()))

export const isPartFocus = (focus: Focus): focus is Kind => focus !== null && focus !== 'pc' && isKind(focus)

/** Garde l'adresse et le navigateur à jour, sans écrire à chaque pixel de curseur. */
export function watchWorkspace(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Vrai pendant qu'on rejoue une adresse de l'historique : surtout ne pas en ajouter une. */
  let replaying = false
  const put = (s: Workspace, how: 'pushState' | 'replaceState') => {
    clearTimeout(timer)
    timer = undefined
    const query = encodeState(shared(s))
    try {
      window.history[how](null, '', `${window.location.pathname}${query ? `?${query}` : ''}`)
    } catch {
      // Page affichée dans un cadre qui interdit de changer l'adresse.
    }
    try {
      window.localStorage.setItem(SAVED, query)
    } catch {
      // Navigation privée : le lien de partage suffit.
    }
  }
  put(useWorkspace.getState(), 'replaceState')
  const off = useWorkspace.subscribe((s, before) => {
    if (encodeState(shared(s)) === encodeState(shared(before))) return
    if (s.step !== before.step && !replaying) {
      // L'entrée qu'on quitte garde les derniers réglages.
      if (timer) put(before, 'replaceState')
      put(s, 'pushState')
      return
    }
    clearTimeout(timer)
    if (replaying) put(s, 'replaceState')
    else timer = setTimeout(() => put(useWorkspace.getState(), 'replaceState'), 250)
  })
  // Retour et avance changent d'étape, jamais la config.
  const back = () => {
    const { step } = decodeState(window.location.search.slice(1))
    replaying = true
    useWorkspace.setState({ step, hover: null, ...viewFor(step) })
    replaying = false
  }
  window.addEventListener('popstate', back)
  return () => {
    off()
    clearTimeout(timer)
    window.removeEventListener('popstate', back)
  }
}
