import { colorGaps, unmet } from '../core/composer'
import { LESSONS, gamingTarget, yearlyPower } from '../core/lessons'
import { STORES } from '../core/model'
import { ownedParts } from '../core/owned'
import { euros } from '../core/money'
import { STORE_INFO } from '../core/stores'
import { useReveal } from '../state/access'
import { useWorkspace } from '../state/workspace'
import { AiNote } from './aipick'
import { AssemblyEntry } from './assembly'
import { Assistant } from './assistant'
import { Button, Meter } from './controls'
import { FinishList } from './finish'
import { FpsPanel } from './fpspanel'
import { GpuCompareButton } from './gpucompare'
import { PartRow } from './partrow'
import { PartSearch } from './partsearch'
import { Rail } from './rail'
import { OwnedNotes, OwnedRow } from './owned'
import { Unlock } from './wallet'
import { useT } from '../i18n/react'

export function PcStep() {
  const { sees } = useReveal()
  const build = useWorkspace((s) => s.build)
  const prefs = useWorkspace((s) => s.prefs)
  const custom = useWorkspace((s) => s.custom)
  const choice = useWorkspace((s) => s.choice)
  const resetParts = useWorkspace((s) => s.resetParts)
  const setPrefs = useWorkspace((s) => s.setPrefs)
  const setStep = useWorkspace((s) => s.setStep)
  const t = useT()
  const outside = STORES.filter((s) => !prefs.stores.includes(s))
  const used = build.lines.reduce((n, l) => n + (l.store === 'leboncoin' ? l.price : 0), 0)
  const missed = unmet(build.parts, prefs)
  const gaps = colorGaps(build.parts, prefs.color, ownedParts(prefs))
  const own = Object.keys(custom).length > 0 || build.lines.some((l) => choice[l.part.id])

  return (
    <div className="step">
      <header className="step__head">
        <h1 tabIndex={-1}>{t('pc.title', { total: euros(build.total) })}</h1>
        <p>{prefs.usage === 'jeux' || prefs.usage === 'stream' || prefs.usage === 'esport' ? `${gamingTarget(build.parts)}.` : t('pc.compatible')}</p>
        <Meter total={build.total} budget={prefs.budget} missing={build.missing} />
        <AiNote />
        <p className="note">{t('pc.power', { n: euros(yearlyPower(build.parts)) })}</p>
        {used > 0 && <p className="note">{t('pc.used', { n: euros(used) })}</p>}
        {missed.length > 0 && <p className="note">{t('pc.missed', { list: missed.join(', ') })}</p>}
        {gaps.length > 0 && (
          <p className="note">{t('pc.gaps', { color: prefs.color === 'indifferent' ? '' : t(`color.${prefs.color}`).toLowerCase(), list: gaps.map((k) => LESSONS[k].title.toLowerCase()).join(', ') })}</p>
        )}
      </header>

      <OwnedNotes />

      {/* En haut : sur téléphone, les résultats restent visibles au-dessus du clavier. */}
      <PartSearch first="pc" />

      {build.missing > 0 && (
        <div className="alert" role="status">
          <p>{own ? t('pc.overChoices') : t('pc.cheapest')}</p>
          <div className="alert__acts">
            {own && <Button onClick={resetParts}>{t('pc.reset')}</Button>}
            {!own && outside.map((store) => (
              <Button key={store} onClick={() => setPrefs({ stores: STORES.filter((s) => s === store || prefs.stores.includes(s)) })}>
                {t('pc.addStore', { store: STORE_INFO[store].label })}
              </Button>
            ))}
            <Button onClick={() => setPrefs({ budget: Math.ceil(build.total / 50) * 50 })}>{t('pc.raise', { n: euros(Math.ceil(build.total / 50) * 50) })}</Button>
          </div>
        </div>
      )}

      <Unlock focus={['pc']} title={t('unlock.pcTitle')} />

      <Rail className="rows rail__track--cards">
        {build.lines.map((line) => (
          line.owned ? <OwnedRow key={line.part.kind} line={line} /> : <PartRow key={line.part.kind} line={line} locked={!sees(line.part.kind)} />
        ))}
      </Rail>
      {own && build.missing === 0 && (
        <Button kind="quiet" onClick={resetParts}>
          {t('pc.resetEtabli')}
        </Button>
      )}

      {/* Esthétique (ajout) : finitions payées sur le reste du budget. */}
      <FinishList />
      <AssemblyEntry />

      {/* Comparateur : catalogue public, la carte du PC est déjà visible dans l'aperçu. */}
      <GpuCompareButton />
      {prefs.usage !== 'bureau' && <FpsPanel />}

      <Assistant label={t('assistant.change')} example={t('pc.askExample')} />

      {/* Publicité pour un autre site du même éditeur : signalée comme telle. */}
      <a className="promo" href="https://tikwave.fr/?utm_source=etbpc" target="_blank" rel="noopener">
        <img src="/tikwave.jpg" alt={t('promo.alt')} width={390} height={560} loading="lazy" decoding="async" />
        <span className="promo__text">
          <span className="promo__tag">{t('promo.tag')}</span>
          <strong>TikWave</strong>
          <span>{t('promo.text')}</span>
          <span className="promo__go">{t('promo.go')}</span>
        </span>
      </a>

      <div className="step__foot">
        <Button kind="primary" onClick={() => setStep('setup')}>
          {t('pc.next')}
        </Button>
      </div>
    </div>
  )
}
