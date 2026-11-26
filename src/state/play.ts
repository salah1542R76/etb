import { create } from 'zustand'
import type { Quality } from '../core/games'
import type { Resolution } from '../core/model'

export type { Quality }
export const QUALITIES: Quality[] = ['bas', 'moyen', 'eleve', 'ultra']

interface Play {
  /** Jeu regardé sur l'écran, ou rien. */
  game: string | null
  quality: Quality
  /** Résolution de l'essai : par défaut celle visée à l'écran « Besoin ». */
  res: Resolution | null
  /** Jeux posés sur le disque pour en voir la place. */
  installed: string[]
  pick(game: string | null): void
  setQuality(quality: Quality): void
  setRes(res: Resolution | null): void
  toggleInstalled(game: string): void
  clearInstalled(): void
}

export const usePlay = create<Play>()((set) => ({
  game: null,
  quality: 'eleve',
  res: null,
  installed: [],
  pick: (game) => set({ game }),
  setQuality: (quality) => set({ quality }),
  setRes: (res) => set({ res }),
  toggleInstalled: (game) => set((s) => ({ installed: s.installed.includes(game) ? s.installed.filter((g) => g !== game) : [...s.installed, game] })),
  clearInstalled: () => set({ installed: [] }),
}))
