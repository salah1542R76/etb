import { create } from 'zustand'
import { ASSEMBLY_STEPS } from '../core/assembly'
import { fingerprint } from '../core/credits'
import type { Kind } from '../core/model'
import { useWallet } from './wallet'
import { useWorkspace } from './workspace'

/** Lancement payé gardé pour cet onglet : le même identifiant renvoyé au serveur ne débite plus. */
const KEY = 'etabli.montage'

interface Saved {
  launchId: string
  print: string
  /** Demande partie sans réponse reçue : le serveur a peut-être déjà débité, on renverra le même identifiant. */
  pending?: boolean
}

const read = (): Saved | undefined => {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    return saved && typeof saved.launchId === 'string' && typeof saved.print === 'string' ? { launchId: saved.launchId, print: saved.print, pending: saved.pending === true } : undefined
  } catch {
    return undefined
  }
}

const write = (saved: Saved | undefined) => {
  try {
    if (saved) sessionStorage.setItem(KEY, JSON.stringify(saved))
    else sessionStorage.removeItem(KEY)
  } catch {
    // Stockage refusé : relancer redemandera au serveur avec un nouvel identifiant.
  }
}

const newLaunchId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

export interface Assembly {
  active: boolean
  /** Étape affichée, de 0 à 11. */
  step: number
  playing: boolean
  /** L'animation de l'étape est allée au bout. */
  ended: boolean
  /** Change à chaque « rejouer » : la scène repart du début de l'étape. */
  run: number
  /** Boîtier masqué pour voir dedans. */
  bare: boolean
  /** Pièce touchée dans la scène, dont on affiche la fiche. */
  info: Kind | undefined
  /** Empreinte `pc` payée pour ce montage (vide quand le site ne fait pas payer). */
  paidPrint: string
  busy: boolean
  /** Lance le montage : paie si besoin (600 crédits, une fois par lancement), puis ouvre le mode. */
  launch(): Promise<boolean>
  /** Lancement déjà payé dans cet onglet pour cette config ? */
  paidHere(print: string): boolean
  exit(): void
  go(step: number): void
  replay(): void
  set(patch: Partial<Pick<Assembly, 'playing' | 'bare' | 'info'>>): void
}

export const useAssembly = create<Assembly>()((set, get) => ({
  active: false,
  step: 0,
  playing: true,
  ended: false,
  run: 0,
  bare: false,
  info: undefined,
  paidPrint: '',
  busy: false,

  paidHere: (print) => {
    const saved = read()
    return saved?.print === print && !saved.pending
  },

  launch: async () => {
    if (get().busy) return false
    set({ busy: true })
    try {
      const wallet = useWallet.getState()
      // Avant la réponse du serveur, tout paraît ouvert : pour une action payante, on attend de savoir.
      if (!wallet.ready) await wallet.load()
      const print = fingerprint(useWorkspace.getState().prefs, 'pc')
      let paidPrint = ''
      if (useWallet.getState().paywall) {
        const saved = read()
        const launchId = saved?.print === print ? saved.launchId : newLaunchId()
        // Gardé avant l'appel : si la réponse se perd après le débit, le prochain essai renvoie le même identifiant et ne repaie pas.
        if (!saved || saved.launchId !== launchId) write({ launchId, print, pending: true })
        const receipt = await useWallet.getState().startAssembly(launchId, print)
        if (receipt === 'autre') write(undefined)
        if (!receipt || receipt === 'autre') return false
        write({ launchId, print: receipt.print })
        paidPrint = receipt.print
      }
      useWorkspace.getState().setView({ focus: 'pc', exploded: true, touring: false })
      set({ active: true, step: 0, playing: true, ended: false, run: get().run + 1, bare: false, info: undefined, paidPrint })
      return true
    } finally {
      set({ busy: false })
    }
  },

  exit: () => {
    set({ active: false, info: undefined })
    const ws = useWorkspace.getState()
    ws.setView({ exploded: false, focus: ws.step === 'pc' ? 'pc' : null })
  },

  go: (step) => set({ step: Math.max(0, Math.min(ASSEMBLY_STEPS - 1, step)), playing: true, ended: false, run: get().run + 1, info: undefined }),
  replay: () => set({ playing: true, ended: false, run: get().run + 1 }),
  set: (patch) => set(patch),
}))
