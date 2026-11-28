import { useEffect } from 'react'
import { pickKey } from '../core/aipick'
import { useRemote } from '../state/remote'
import { useWorkspace } from '../state/workspace'
import { useT } from '../i18n/react'

/** L'IA choisit par défaut, une fois l'écran Besoin passé et les réglages posés un instant (un curseur qui glisse ne compte pas). */
export function useAiPick() {
  const step = useWorkspace((s) => s.step)
  const print = useWorkspace((s) => pickKey(s.prefs))
  const pinned = useWorkspace((s) => Object.keys(s.custom).length > 0)
  const chat = useRemote((s) => s.chat)
  const picking = useRemote((s) => s.picking)
  useEffect(() => {
    if (step === 'besoin') return
    const id = setTimeout(() => void useRemote.getState().autoPick(), 1200)
    return () => clearTimeout(id)
  }, [step, print, pinned, chat, picking])
}

/** Dit quand l'IA travaille et quand la config affichée vient d'elle. Rien quand c'est le choix du site. */
export function AiNote() {
  const print = useWorkspace((s) => pickKey(s.prefs))
  const busy = useRemote((s) => s.picking === print)
  const applied = useWorkspace((s) => {
    const pick = s.aiPicks[print]
    return !!pick && s.build.parts.cpu.id === pick.cpu && s.build.parts.gpu.id === pick.gpu
  })
  const t = useT()
  return (
    <p className="note aipick" role="status">
      {busy ? t('ai.busy') : applied ? t('ai.done') : ''}
    </p>
  )
}
