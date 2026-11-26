import { create } from 'zustand'

export type Theme = 'auto' | 'clair' | 'sombre'
/** Ambiance de la pièce en 3D. */
export type RoomStyle = 'clair' | 'foret' | 'minuit'

interface Saved {
  theme: Theme
  sound: boolean
  room: RoomStyle
}

const THEMES: Theme[] = ['auto', 'clair', 'sombre']
const ROOMS: RoomStyle[] = ['clair', 'foret', 'minuit']
const KEY = 'etabli.confort'

export const isDark = (theme: Theme, system: boolean) => (theme === 'auto' ? system : theme === 'sombre')

export function readComfort(raw: string | null): Saved {
  let data: Partial<Record<keyof Saved, unknown>> = {}
  try {
    data = (JSON.parse(raw ?? '{}') as typeof data | null) ?? {}
  } catch {
    // Réglage abîmé : on repart des valeurs par défaut.
  }
  return {
    theme: THEMES.find((t) => t === data.theme) ?? 'auto',
    sound: typeof data.sound === 'boolean' ? data.sound : true,
    room: ROOMS.find((r) => r === data.room) ?? 'clair',
  }
}

const systemDark = () => (typeof window === 'undefined' || !window.matchMedia ? undefined : window.matchMedia('(prefers-color-scheme: dark)'))

function load(): Saved {
  try {
    return readComfort(typeof window === 'undefined' ? null : window.localStorage.getItem(KEY))
  } catch {
    return readComfort(null)
  }
}

interface Comfort extends Saved {
  dark: boolean
  set(patch: Partial<Saved>): void
}

export const useComfort = create<Comfort>()((set, get) => {
  const start = load()
  const query = systemDark()
  query?.addEventListener?.('change', () => set({ dark: isDark(get().theme, query.matches) }))
  return {
    ...start,
    dark: isDark(start.theme, query?.matches ?? false),
    set: (patch) => {
      const { theme, sound, room } = { ...get(), ...patch }
      set({ theme, sound, room, dark: isDark(theme, query?.matches ?? false) })
      try {
        window.localStorage.setItem(KEY, JSON.stringify({ theme, sound, room }))
      } catch {
        // Navigation privée : le réglage vaut pour cette visite.
      }
    },
  }
})
