import { create } from 'zustand'

/** L'événement que Chrome envoie quand le site peut s'installer (pas encore dans les types du DOM). */
interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

interface Pwa {
  /** Nouvelle version téléchargée, en attente du feu vert de la personne. */
  waiting: ServiceWorker | null
  /** Gardé pour le bouton « Installer l'appli » de Réglages. */
  prompt: InstallEvent | null
  installed: boolean
}

export const usePwa = create<Pwa>(() => ({ waiting: null, prompt: null, installed: false }))

export type InstallMode = 'installee' | 'bouton' | 'ios' | 'aucun'

/** Ce que Réglages propose : rien si c'est déjà l'appli, le bouton du navigateur s'il existe, sinon le geste iOS. */
export function installMode(o: { standalone: boolean; prompt: boolean; ua: string; touchPoints: number }): InstallMode {
  if (o.standalone) return 'installee'
  if (o.prompt) return 'bouton'
  // L'iPad se présente comme un Mac ; seul l'écran tactile le trahit.
  const ios = /iPhone|iPad|iPod/.test(o.ua) || (/Macintosh/.test(o.ua) && o.touchPoints > 1)
  return ios ? 'ios' : 'aucun'
}

export const standalone = (): boolean =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export async function install(): Promise<void> {
  const event = usePwa.getState().prompt
  if (!event) return
  // Chrome n'accepte qu'un seul appel par événement.
  usePwa.setState({ prompt: null })
  await event.prompt()
  if ((await event.userChoice).outcome === 'accepted') usePwa.setState({ installed: true })
}

let asked = false

/** « Recharger » : la nouvelle version prend la main, puis la page se recharge (voir controllerchange). */
export function applyUpdate(): void {
  const waiting = usePwa.getState().waiting
  if (!waiting) return
  // Un autre onglet a déjà donné le feu vert : la version est active, il reste à recharger.
  if (waiting.state === 'activated') return window.location.reload()
  asked = true
  waiting.postMessage('recharger')
}

async function register(): Promise<void> {
  const sw = navigator.serviceWorker
  const reg = await sw.register('/sw.js', { scope: '/' })
  // Seulement une mise à jour : au tout premier passage, rien ne contrôlait la page.
  const offer = (w: ServiceWorker | null) => {
    if (w && sw.controller) usePwa.setState({ waiting: w })
  }
  offer(reg.waiting)
  reg.addEventListener('updatefound', () => {
    const w = reg.installing
    w?.addEventListener('statechange', () => {
      if (w.state === 'installed') offer(w)
    })
  })
  // Un onglet resté ouvert des jours sur un téléphone vérifie à chaque retour.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') reg.update().catch(() => undefined)
  })
  // Jamais de rechargement surprise (un paiement peut être en cours) : seulement après « Recharger ».
  sw.addEventListener('controllerchange', () => {
    if (asked) window.location.reload()
  })
}

/** Appelé une fois au démarrage. Le service worker n'existe qu'en production : en développement il gênerait Vite. */
export function startPwa(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Pas de bandeau du navigateur : le bouton discret de Réglages suffit.
    e.preventDefault()
    usePwa.setState({ prompt: e as InstallEvent })
  })
  window.addEventListener('appinstalled', () => usePwa.setState({ prompt: null, installed: true }))
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  const go = () => void register().catch((e: unknown) => console.warn('[sw]', e))
  if (document.readyState === 'complete') go()
  else window.addEventListener('load', go, { once: true })
}
