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
import { t as tr } from '../i18n'
import { useLang, useT } from '../i18n/react'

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
  const t = useT()
  const label = !paywall || admin ? t('asm.build') : resume ? t('asm.resume') : t('asm.buildPrice', { price: creditsText(ASSEMBLY_PRICE) })

  const [failed, setFailed] = useState(false)
  const go = async () => {
    const ok = await launch()
    setFailed(!ok)
    if (ok) play('win')
  }

  return (
    <section className="assembly-entry" aria-label={t('asm.label')}>
      <h2>{t('asm.title')}</h2>
      <p>{t('asm.lead')}</p>
      {paywall && !admin && <p className="note">{resume ? t('asm.paid') : t('asm.includes', { price: creditsText(ASSEMBLY_PRICE), credits: creditsText(credits) })}</p>}
      <Button kind="primary" onClick={() => void go()} disabled={busy}>
        {busy ? t('asm.opening') : label}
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
  const t = useT()
  const lang = useLang()
  // La langue aussi : les étapes sont écrites dans la langue courante.
  const steps = useMemo(() => assemblySteps(parts), [parts, lang])
  const s = steps[step]!
  const last = step === ASSEMBLY_STEPS - 1
  const { has } = useAccess()

  // Annuler un réglage pendant le montage change la config : celle qui a été payée n'est plus à l'écran.
  const drifted = paidPrint !== '' && fingerprint(prefs, 'pc') !== paidPrint && !has('pc')
  useEffect(() => {
    if (!drifted) return
    exit()
    window.dispatchEvent(new CustomEvent('etabli:note', { detail: tr('asm.changed') }))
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
            {t('asm.quit')}
          </Button>
        </div>
        <div className="assembly__bar" role="progressbar" aria-label={t('asm.progress')} aria-valuemin={1} aria-valuemax={ASSEMBLY_STEPS} aria-valuenow={step + 1}>
          <span style={{ width: `${((step + 1) / ASSEMBLY_STEPS) * 100}%` }} />
        </div>
        <h1 tabIndex={-1}>{s.title}</h1>
      </header>

      <div className="assembly__controls" role="toolbar" aria-label={t('asm.controls')}>
        <button type="button" className="btn" onClick={() => go(step - 1)} disabled={step === 0}>
          {t('asm.prev')}
        </button>
        <button type="button" className="btn" onClick={toggle} aria-pressed={playing}>
          {playing ? t('asm.pause') : t('asm.play')}
        </button>
        <button type="button" className="btn" onClick={replay}>
          {t('asm.replay')}
        </button>
        {last ? (
          <button type="button" className="btn btn--primary" onClick={exit}>
            {t('asm.finish')}
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={() => go(step + 1)}>
            {t('asm.next')}
          </button>
        )}
      </div>
      <Toggle label={t('asm.hideCase')} hint={t('asm.hideCaseHint')} checked={bare} onChange={(b) => set({ bare: b })} />

      {line && (
        <aside className="assembly__info" aria-label={t('asm.info')}>
          <h2>{LESSONS[line.part.kind].title}</h2>
          <p className="sheet__name">
            {line.part.brand} {line.part.name}
          </p>
          <p>{LESSONS[line.part.kind].role}</p>
          <Button kind="quiet" onClick={() => set({ info: undefined })}>
            {t('asm.closeInfo')}
          </Button>
        </aside>
      )}

      <section className="assembly__text">
        <h2>{t('asm.where')}</h2>
        <p>{s.where}</p>
        <h2>{t('asm.how')}</h2>
        <ol>
          {s.how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
        {s.screws && (
          <>
            <h2>{t('asm.screws')}</h2>
            <p>{s.screws}</p>
          </>
        )}
        {s.plugs && (
          <>
            <h2>{t('asm.plugs')}</h2>
            <ul>
              {s.plugs.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </>
        )}
        <h2>{t('asm.mistakes')}</h2>
        <ul>
          {s.mistakes.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <h2>{t('asm.safety')}</h2>
        <ul>
          {s.safety.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="note">{t('asm.note')}</p>
      </section>
    </div>
  )
}
