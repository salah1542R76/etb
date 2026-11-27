import { useEffect } from 'react'
import { GEAR_LESSONS, LESSONS, partFacts } from '../core/lessons'
import { SECTION_OF } from '../core/credits'
import { KINDS, isCategory, type Category, type Kind } from '../core/model'
import { STORE_INFO, searchUrl } from '../core/stores'
import { useReveal } from '../state/access'
import { isPartFocus, useWorkspace, type Focus } from '../state/workspace'
import { AssemblyEntry } from './assembly'
import { Button, Price } from './controls'
import { Glyph, type GlyphName } from './glyphs'
import { StorageGauge } from './storage'
import { Unlock } from './wallet'
import { t as tr } from '../i18n'
import { useT } from '../i18n/react'

/** Commandes de la scène, dans la barre du haut. */
export function SceneTools() {
  const focus = useWorkspace((s) => s.focus)
  const exploded = useWorkspace((s) => s.exploded)
  const touring = useWorkspace((s) => s.touring)
  const look = useWorkspace((s) => s.look)
  const setView = useWorkspace((s) => s.setView)
  const inside = focus === 'pc' || isPartFocus(focus)
  const t = useT()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      const s = useWorkspace.getState()
      if (isPartFocus(s.focus)) s.look('pc')
      else if (s.exploded) s.setView({ exploded: false })
      else s.look(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const tool = (name: GlyphName, label: string, pressed: boolean, act: () => void) => (
    <button type="button" className="icon" aria-label={label} title={label} aria-pressed={pressed} onClick={act}>
      <Glyph name={name} />
    </button>
  )
  return (
    <div className="bar glass scene-tools" role="toolbar" aria-label={t('shell.stage')}>
      {tool('whole', t('explore.room'), focus === null, () => {
        setView({ exploded: false })
        look(null)
      })}
      {tool('inside', t('explore.inside'), inside && !exploded, () => {
        setView({ exploded: false })
        look('pc')
      })}
      {tool('burst', t('explore.exploded'), exploded, () => {
        look('pc')
        setView({ exploded: !exploded })
      })}
      {tool(touring ? 'stop' : 'play', touring ? t('explore.stopTour') : t('explore.tour'), touring, () => setView({ touring: !touring }))}
      <button type="button" className="icon" aria-label={t('explore.photo')} title={t('explore.photo')} onClick={() => window.dispatchEvent(new Event('etabli:photo'))}>
        <Glyph name="camera" />
      </button>
    </div>
  )
}

const nameOf = (focus: Exclude<Focus, null>) => {
  const name = focus === 'pc' ? 'PC' : isPartFocus(focus) ? LESSONS[focus].title : isCategory(focus) ? GEAR_LESSONS[focus].title : ''
  // « SSD » reste en capitales dans les deux langues.
  if (name === 'SSD') return name
  return name === 'PC' ? name : name.toLowerCase()
}

/** Fiche de ce qu'on regarde, dans la visite plein écran. */
export function Explore() {
  const focus = useWorkspace((s) => s.focus)
  const look = useWorkspace((s) => s.look)
  const gear = useWorkspace((s) => s.gear)
  const setStep = useWorkspace((s) => s.setStep)
  const tour: Exclude<Focus, null>[] = ['pc', ...KINDS.filter((k) => k !== 'case'), ...gear.lines.map((l) => l.category)]
  const at = focus ? tour.indexOf(focus) : -1
  const touring = useWorkspace((s) => s.touring)
  const next = tour[(at + 1 + tour.length) % tour.length]!
  // La visite guidée avance seule et s'arrête dès qu'on quitte l'étape.
  useEffect(() => {
    if (!touring) return
    const t = setTimeout(() => look(next), at < 0 ? 300 : 5200)
    return () => clearTimeout(t)
  }, [touring, at, next, look])
  useEffect(() => () => useWorkspace.getState().setView({ touring: false }), [])
  const go = (step: number) => look(tour[(at + step + tour.length) % tour.length]!)
  const t = useT()

  return (
    <div className="sheet">
      <p className="visually-hidden" role="status">
        {focus === null ? t('explore.room') : nameOf(focus)}
      </p>
      {focus === null && (
        <>
          <h1 tabIndex={-1}>{t('explore.title')}</h1>
          <p>{t('explore.lead')}</p>
          <ul className="jump">
            <li>
              <Button onClick={() => look('pc')}>PC</Button>
            </li>
            {gear.lines.map((l) => (
              <li key={l.category}>
                <Button onClick={() => look(l.category)}>{GEAR_LESSONS[l.category].title}</Button>
              </li>
            ))}
          </ul>
          <AssemblyEntry />
        </>
      )}
      {(focus === 'pc' || focus === 'case') && <TowerSheet />}
      {isPartFocus(focus) && focus !== 'case' && <PartSheet kind={focus} />}
      {focus !== null && isCategory(focus) && <GearSheet category={focus} />}
      <div className="sheet__acts">
        {focus !== null && (
          <>
            <Button onClick={() => go(1)}>{t('explore.next', { name: nameOf(tour[(at + 1 + tour.length) % tour.length]!) })}</Button>
          </>
        )}
        {focus === null && (
          <Button kind="primary" onClick={() => setStep('achat')}>
            {t('explore.toBuy')}
          </Button>
        )}
      </div>
    </div>
  )
}

function TowerSheet() {
  const parts = useWorkspace((s) => s.build.parts)
  const look = useWorkspace((s) => s.look)
  const line = useWorkspace((s) => s.build.lines.find((l) => l.part.kind === 'case')!)
  const { sees } = useReveal()
  const seen = sees('case')
  const t = useT()
  return (
    <>
      <h1 tabIndex={-1}>{t('explore.pc')}</h1>
      <p>
        {seen && `${parts.case.brand} ${parts.case.name}. `}
        {LESSONS.case.role}
      </p>
      <ul className="jump">
        {KINDS.filter((k) => k !== 'case').map((k) => (
          <li key={k}>
            <Button onClick={() => look(k)}>{LESSONS[k].title}</Button>
          </li>
        ))}
      </ul>
      {seen ? (
        <p className="sheet__price">
          {LESSONS.case.title} <Price value={line.price} basis={line.basis} />
        </p>
      ) : (
        <Unlock focus={['pc']} title={t('unlock.pcTitle')} />
      )}
      <AssemblyEntry />
    </>
  )
}

function PartSheet({ kind }: { kind: Kind }) {
  const build = useWorkspace((s) => s.build)
  const { sees } = useReveal()
  const line = build.lines.find((l) => l.part.kind === kind)!
  const lesson = LESSONS[kind]
  if (!sees(kind)) {
    return (
      <>
        <h1 tabIndex={-1}>{lesson.title}</h1>
        <p>{lesson.role}</p>
        <p className="detail__image">{lesson.image}</p>
        <Unlock focus={['pc']} title={tr('unlock.pcTitle')} />
      </>
    )
  }
  return (
    <>
      <h1 tabIndex={-1}>{lesson.title}</h1>
      <p className="sheet__name">
        {line.part.brand} {line.part.name}
      </p>
      <p>{lesson.role}</p>
      <p className="detail__image">{lesson.image}</p>
      <ul className="facts">
        {partFacts(build.parts, kind).map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <p>{line.part.why}</p>
      {line.part.kind === 'ssd' && <StorageGauge gb={line.part.gb} />}
      <p className="sheet__price">
        <Price value={line.price} basis={line.basis} />
        {line.price > 0 && (
          <a href={searchUrl(line.store, line.part.query, line.price * 1.15)} target="_blank" rel="noopener noreferrer">
            {tr('common.searchOn', { store: STORE_INFO[line.store].label })}
          </a>
        )}
      </p>
    </>
  )
}

function GearSheet({ category }: { category: Category }) {
  const line = useWorkspace((s) => s.gear.lines.find((l) => l.category === category))
  const { sees } = useReveal()
  const lesson = GEAR_LESSONS[category]
  if (!line) return null
  if (!sees(category)) {
    return (
      <>
        <h1 tabIndex={-1}>{lesson.title}</h1>
        <p>{lesson.role}</p>
        <p className="detail__image">{lesson.image}</p>
        <Unlock focus={[SECTION_OF[category]]} title={tr('unlock.setupTitle')} />
      </>
    )
  }
  return (
    <>
      <h1 tabIndex={-1}>{lesson.title}</h1>
      <p className="sheet__name">
        {line.item.brand} {line.item.name}
      </p>
      <p>{lesson.role}</p>
      <p className="detail__image">{lesson.image}</p>
      <ul className="facts">
        {line.item.facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <p>{line.item.why}</p>
      <p className="sheet__price">
        <Price value={line.price} basis={line.basis} />
        <a href={searchUrl(line.store, line.item.query, line.price * 1.15)} target="_blank" rel="noopener noreferrer">
          {tr('common.searchOn', { store: STORE_INFO[line.store].label })}
        </a>
      </p>
    </>
  )
}
