import { en } from './en'
import { fr, type Key } from './fr'

/**
 * Langue de l'interface. Les textes courts vivent dans fr.ts et en.ts (mêmes clés, vérifiées par TypeScript) ;
 * les longs textes structurés (leçons, étapes du montage, notes des jeux) ont leur version anglaise dans content-en.ts
 * et assembly-en.ts, typées sur la forme française. Le catalogue (noms, specs, prix) est commun aux deux langues.
 * Ce module ne dépend pas de React : le serveur s'en sert aussi, en passant la langue de la requête.
 */
export type Lang = 'fr' | 'en'
export const LANGS: readonly Lang[] = ['fr', 'en']
export type { Key }

const STORE = 'etabli.langue'
const DICTS = { fr, en } as const

export type Vars = Record<string, string | number>

/** Choix gardé, sinon la langue du navigateur : français pour toute variante de fr, anglais sinon. */
export function detectLang(saved: string | null | undefined, browser: string | undefined): Lang {
  if (saved === 'fr' || saved === 'en') return saved
  return browser?.toLowerCase().startsWith('fr') ? 'fr' : 'en'
}

function initial(): Lang {
  // Hors navigateur (tests, serveur) : le français, langue d'origine du site.
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'fr'
  let saved: string | null = null
  try {
    saved = localStorage.getItem(STORE)
  } catch {
    // Stockage refusé : la langue du navigateur suffit.
  }
  return detectLang(saved, navigator.language)
}

let current: Lang = initial()
const listeners = new Set<() => void>()

export const lang = (): Lang => current
export const subscribeLang = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}
export const locale = (l: Lang = current) => (l === 'fr' ? 'fr-FR' : 'en-GB')

/** Texte d'une clé, avec `{nom}` remplacé et le pluriel choisi d'après `n` (règles du français ou de l'anglais). */
export function t(key: Key, vars?: Vars, l: Lang = current): string {
  const entry = DICTS[l][key] as string | { one: string; other: string }
  const text = typeof entry === 'string' ? entry : new Intl.PluralRules(locale(l)).select(Number(vars?.n ?? 0)) === 'one' ? entry.one : entry.other
  return vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole)) : text
}

/** Nombre écrit à la façon de la langue : « 1 000 » ou « 1,000 ». */
export const num = (n: number, l: Lang = current, options?: Intl.NumberFormatOptions) => n.toLocaleString(locale(l), options)

/** Le même objet dans les deux langues : on lit toujours la version de la langue courante (leçons, libellés). */
export function bilingual<T extends object>(french: T, english: T): T {
  return new Proxy(french, { get: (target, prop) => Reflect.get(current === 'en' ? english : target, prop) })
}

/** Remplace des champs texte d'un objet par leur version anglaise quand la langue l'est. */
export function localizeFields<T extends object>(target: T, english: Partial<T> | undefined): T {
  if (!english) return target
  for (const field of Object.keys(english) as (keyof T)[]) {
    const french = target[field]
    Object.defineProperty(target, field, { get: () => (current === 'en' ? english[field] : french), enumerable: true, configurable: true })
  }
  return target
}

function applyDocument(l: Lang) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = l
  document.title = t('meta.title', undefined, l)
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('meta.description', undefined, l))
}

export function setLang(l: Lang): void {
  try {
    localStorage.setItem(STORE, l)
  } catch {
    // Stockage refusé (ou pas de navigateur) : la langue tient jusqu'à la fermeture de la page.
  }
  current = l
  applyDocument(l)
  for (const listener of listeners) listener()
}

applyDocument(current)
