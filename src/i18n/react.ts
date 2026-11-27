import { useCallback, useSyncExternalStore } from 'react'
import { lang, subscribeLang, t, type Key, type Lang, type Vars } from '.'

/** La langue courante ; le composant se redessine quand elle change. */
export const useLang = (): Lang => useSyncExternalStore(subscribeLang, lang, lang)

/** `t` lié à la langue courante : le composant se redessine quand elle change. */
export function useT() {
  const l = useLang()
  return useCallback((key: Key, vars?: Vars) => t(key, vars, l), [l])
}
