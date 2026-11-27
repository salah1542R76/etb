import { useEffect, useMemo, useState } from 'react'
import { ASSEMBLY_STEPS, assemblySteps, progressText } from '../core/assembly'
import { ASSEMBLY_PRICE, creditsText, fingerprint } from '../core/credits'
import { LESSONS } from '../core/lessons'
import { useAccess } from '../state/access'
import { useAssembly } from '../state/assembly'
import { play } from '../state/sound'
import { useWallet } from '../state/wallet'
import { useWorkspace } from '../state/workspace'
import { Button, Toggle } from './controls'

/** Entrée du montage en 3D, dans l'étape PC et dans la visite. */
export function AssemblyEntry() {
  const { paywall } = useAccess()
  const admin = useWallet((s) => s.admin)
  const credits = useWallet((s) => s.credits)
  const note = useWallet((s) => s.note)
  const panel = useWallet((s) => s.panel)
  const busy = useAssembly((s) => s.busy)
  const launch = useAssembly((s) => s.launch)
  const paidHere = useAssembly((s) => s.paidHere)
  const prefs = useWorkspace((s) => s.prefs)
  const resume = paywall && paidHere(fingerprint(prefs, 'pc'))
  const label = !paywall || admin ? 'Monter mon PC en 3D' : resume ? 'Reprendre le montage en 3D' : `Monter mon PC en 3D (${creditsText(ASSEMBLY_PRICE)})`

  const [failed, setFailed] = useState(false)
  const go = async () => {
    const ok = await launch()
    setFailed(!ok)
    if (ok) play('win')
  }

  return (
    <section className="assembly-entry" aria-label="Montage en 3D">
      <h2>Le montage, pas à pas</h2>
      <p>Douze étapes animées avec tes pièces, de la boîte au premier démarrage : où va chaque pièce, dans quel sens, combien de vis, les erreurs à éviter.</p>
      {paywall && !admin && <p className="note">{resume ? 'Déjà payé dans cet onglet pour cette config.' : `Inclut le détail du PC. Tu as ${creditsText(credits)}.`}</p>}
      <Button kind="primary" onClick={() => void go()} disabled={busy}>
        {busy ? 'Ouverture…' : label}
      </Button>
      {failed && note && !panel && !busy && (
        <p className="note" role="alert">
          {note}
        </p>
      )}
    </section>
  )
}

/** Le panneau du montage : progression, commandes, explication de l'étape. */
export function AssemblyPanel() {
  const parts = useWorkspace((s) => s.build.parts)
  const prefs = useWorkspace((s) => s.prefs)
  const build = useWorkspace((s) => s.build)
  const step = useAssembly((s) => s.step)
  const playing = useAssembly((s) => s.playing)
  const ended = useAssembly((s) => s.ended)
  const bare = useAssembly((s) => s.bare)
  const info = useAssembly((s) => s.info)
  const paidPrint = useAssembly((s) => s.paidPrint)
  const { go, replay, exit, set } = useAssembly.getState()
  const steps = useMemo(() => assemblySteps(parts), [parts])
  const s = steps[step]!
  const last = step === ASSEMBLY_STEPS - 1
  const { has } = useAccess()

  // Annuler un réglage pendant le montage change la config : celle qui a été payée n'est plus à l'écran.
  const drifted = paidPrint !== '' && fingerprint(prefs, 'pc') !== paidPrint && !has('pc')
  useEffect(() => {
    if (!drifted) return
    exit()
    window.dispatchEvent(new CustomEvent('etabli:note', { detail: 'La config a changé : montage fermé.' }))
  }, [drifted, exit])

  // Échap quitte le montage, avant les raccourcis de la visite (qui rouvriraient le bureau).
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as Element).closest('input, textarea, [role="dialog"]')) return
      e.stopImmediatePropagation()
      exit()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [exit])

  useEffect(() => {
    // Chaque étape se lit depuis le haut, y compris en arrivant de l'étape PC déjà défilée.
    document.querySelector<HTMLElement>('.panel__scroll')?.scrollTo({ top: 0 })
    document.querySelector<HTMLElement>('.assembly h1')?.focus({ preventScroll: true })
  }, [step])

  const toggle = () => (playing ? set({ playing: false }) : ended ? replay() : set({ playing: true }))
  const line = info && build.lines.find((l) => l.part.kind === info)

  return (
    <div className="assembly">
      <header className="assembly__head">
        <div className="assembly__top">
          <p className="assembly__count" aria-live="polite">
            {progressText(step)}
          </p>
          <Button kind="quiet" onClick={exit}>
            Quitter le montage
          </Button>
        </div>
        <div className="assembly__bar" role="progressbar" aria-label="Progression du montage" aria-valuemin={1} aria-valuemax={ASSEMBLY_STEPS} aria-valuenow={step + 1}>
          <span style={{ width: `${((step + 1) / ASSEMBLY_STEPS) * 100}%` }} />
        </div>
        <h1 tabIndex={-1}>{s.title}</h1>
      </header>

      <div className="assembly__controls" role="toolbar" aria-label="Commandes du montage">
        <button type="button" className="btn" onClick={() => go(step - 1)} disabled={step === 0}>
          Précédente
        </button>
        <button type="button" className="btn" onClick={toggle} aria-pressed={playing}>
          {playing ? 'Pause' : 'Lecture'}
        </button>
        <button type="button" className="btn" onClick={replay}>
          Rejouer
        </button>
        {last ? (
          <button type="button" className="btn btn--primary" onClick={exit}>
            Terminer
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={() => go(step + 1)}>
            Suivante
          </button>
        )}
      </div>
      <Toggle label="Masquer le boîtier" hint="Pour voir l’intérieur sous tous les angles" checked={bare} onChange={(b) => set({ bare: b })} />

      {line && (
        <aside className="assembly__info" aria-label="Pièce touchée">
          <h2>{LESSONS[line.part.kind].title}</h2>
          <p className="sheet__name">
            {line.part.brand} {line.part.name}
          </p>
          <p>{LESSONS[line.part.kind].role}</p>
          <Button kind="quiet" onClick={() => set({ info: undefined })}>
            Fermer la fiche
          </Button>
        </aside>
      )}

      <section className="assembly__text">
        <h2>Où</h2>
        <p>{s.where}</p>
        <h2>Comment</h2>
        <ol>
          {s.how.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
        {s.screws && (
          <>
            <h2>Vis</h2>
            <p>{s.screws}</p>
          </>
        )}
        {s.plugs && (
          <>
            <h2>Branchements</h2>
            <ul>
              {s.plugs.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </>
        )}
        <h2>Erreurs classiques</h2>
        <ul>
          {s.mistakes.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <h2>Sans rien abîmer</h2>
        <ul>
          {s.safety.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <p className="note">Les gestes sont ceux de la plupart des modèles. Le manuel de ta carte mère et celui de ton boîtier font foi s’ils disent autre chose. Touche une pièce dans la scène pour voir sa fiche.</p>
      </section>
    </div>
  )
}
