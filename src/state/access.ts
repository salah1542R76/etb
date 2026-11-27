import { useMemo } from 'react'
import { SECTIONS, SECTION_OF, fingerprint, keyOf, revealed, type Section } from '../core/credits'
import { isCategory, type Category, type Kind } from '../core/model'
import { useWallet } from './wallet'
import { useWorkspace } from './workspace'

/** Quelles sections de la config actuelle sont débloquées, et leurs clés. Tout est ouvert quand le site ne fait pas payer. */
export function useAccess() {
  const prefs = useWorkspace((s) => s.prefs)
  const paywall = useWallet((s) => s.paywall && s.ready)
  const unlocks = useWallet((s) => s.unlocks)
  const admin = useWallet((s) => s.admin)
  return useMemo(() => {
    const prints = Object.fromEntries(SECTIONS.map((s) => [s, fingerprint(prefs, s)])) as Record<Section, string>
    const has = (section: Section) => !paywall || admin || unlocks.includes(keyOf(section, prints[section]))
    return { paywall, has, prints, locked: SECTIONS.filter((s) => !has(s)) }
  }, [paywall, admin, unlocks, prefs])
}

/** Ce que l'aperçu laisse voir : tout pour une section débloquée, un échantillon sinon. */
export function useReveal() {
  const access = useAccess()
  const build = useWorkspace((s) => s.build)
  const gear = useWorkspace((s) => s.gear)
  const owned = useWorkspace((s) => s.prefs.owned)
  return useMemo(() => {
    const pc = revealed('pc', access.has('pc'), build.lines.map((l) => l.part.kind))
    const gearShown = new Set<string>()
    for (const section of ['peripheriques', 'confort'] as const) {
      const here = gear.lines.filter((l) => SECTION_OF[l.category] === section).map((l) => l.category)
      for (const id of revealed(section, access.has(section), here)) gearShown.add(id)
    }
    // Ce qu'on a déjà est à soi : toujours visible.
    return { ...access, sees: (id: Kind | Category) => !!owned?.[id] || (isCategory(id) ? gearShown.has(id) : pc.has(id)) }
  }, [access, build, gear, owned])
}
