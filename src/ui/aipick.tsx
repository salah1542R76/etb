import { configKey, useRemote } from '../state/remote'
import { useWorkspace } from '../state/workspace'
import { useT } from '../i18n/react'
import { Button } from './controls'

/** Le bouton « l'IA choisit » : seulement quand l'IA est branchée et qu'il y a quelque chose à choisir. */
export function AiPick({ onDone }: { onDone?: () => void }) {
  const chat = useRemote((s) => s.chat)
  const busy = useRemote((s) => s.picking)
  const picked = useRemote((s) => s.picked)
  const run = useRemote((s) => s.aiPick)
  const usage = useWorkspace((s) => s.prefs.usage)
  const owned = useWorkspace((s) => s.prefs.owned)
  const now = useWorkspace(() => configKey())
  const t = useT()
  if (!chat || usage === 'bureau' || (owned?.cpu && owned.gpu)) return null
  return (
    <section className="group aipick">
      <Button onClick={() => !busy && void run().then(onDone)} disabled={busy}>
        {busy ? t('ai.busy') : t('ai.button')}
      </Button>
      <p className="note" role="status">
        {picked && picked.at === now ? picked.text : t('ai.note')}
      </p>
    </section>
  )
}
