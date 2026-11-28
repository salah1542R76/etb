import { useEffect, useMemo, useRef, useState } from 'react'
import { alternatives } from '../core/composer'
import { LESSONS, partFacts } from '../core/lessons'
import type { Line } from '../core/model'
import { euros, signedEuros } from '../core/money'
import { useWorkspace } from '../state/workspace'
import { Button, Price, StoreName, StorePick } from './controls'
import { TodayPrices } from './purchase'
import { Rail } from './rail'
import { StorageGauge } from './storage'
import { LockedRow } from './wallet'
import { useT } from '../i18n/react'

const CLOSE = 6

/** Une pièce du PC : son rôle quand on l'ouvre, et de quoi la remplacer. Verrouillée, elle ne montre que son rôle. */
export function PartRow({ line, locked }: { line: Line; locked?: boolean }) {
  return locked ? <LockedRow label={LESSONS[line.part.kind].title} /> : <OpenPartRow line={line} />
}

function OpenPartRow({ line }: { line: Line }) {
  const { part } = line
  const kind = part.kind
  const open = useWorkspace((s) => s.focus === kind)
  const hovered = useWorkspace((s) => s.hover === kind)
  const chosen = useWorkspace((s) => s.custom[kind] === part.id)
  const look = useWorkspace((s) => s.look)
  const point = useWorkspace((s) => s.point)
  const row = useRef<HTMLLIElement>(null)
  const lesson = LESSONS[kind]
  const t = useT()

  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: 'nearest', inline: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [open])

  return (
    <li ref={row} className="row" data-open={open || undefined} data-hover={hovered || undefined} onPointerEnter={() => point(kind)} onPointerLeave={() => point(null)}>
      <button type="button" className="row__main" aria-expanded={open} onClick={() => look(open ? 'pc' : kind)}>
        <span className="row__kind">{lesson.title}</span>
        <span className="row__name">
          {part.brand} {part.name}
        </span>
        <span className="row__why">{chosen ? t('common.yourChoice') : part.why}</span>
        <span className="row__more">{open ? t('common.close') : t('common.understand')}</span>
      </button>
      <div className="row__side">
        <Price value={line.price} basis={line.basis} />
        {line.price > 0 && <StoreName store={line.store} />}
      </div>
      {open && <PartDetail line={line} />}
    </li>
  )
}

function PartDetail({ line }: { line: Line }) {
  const { kind } = line.part
  const build = useWorkspace((s) => s.build)
  const prefs = useWorkspace((s) => s.prefs)
  const choice = useWorkspace((s) => s.choice)
  const setPart = useWorkspace((s) => s.setPart)
  const [all, setAll] = useState(false)
  const lesson = LESSONS[kind]
  const list = useMemo(() => alternatives(build, prefs, kind, choice), [build, prefs, kind, choice])
  const near = useMemo(() => [...list].sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta)).slice(0, CLOSE).sort((a, b) => a.delta - b.delta), [list])
  const shown = all ? list : near
  const t = useT()

  return (
    <div className="detail">
      <p>{lesson.role}</p>
      <p className="detail__image">{lesson.image}</p>
      <ul className="facts">
        {partFacts(build.parts, kind).map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      {line.part.kind === 'ssd' && <StorageGauge gb={line.part.gb} />}
      {line.price > 0 && <StorePick item={line.part} store={line.store} />}
      {line.price > 0 && <TodayPrices itemId={line.part.id} catalog={line.price} />}
      <h3>{t('partrow.replace')}</h3>
      <p className="note">{lesson.look}</p>
      {shown.length === 0 && <p className="note">{t('partrow.none')}</p>}
      <Rail className="swaps rail__track--stack">
        {shown.map((alt) => (
          <li key={alt.part.id}>
            <button type="button" data-sound="win" onClick={() => setPart(alt.part.id)}>
              <span>
                {alt.part.brand} {alt.part.name}
                {alt.alsoChanges.length > 0 && <small>{t('partrow.also', { list: alt.alsoChanges.map((k) => LESSONS[k].title.toLowerCase()).join(', ') })}</small>}
              </span>
              <span className="price">
                {signedEuros(alt.delta)}
                <small>{t('partrow.total', { total: euros(alt.build.total) })}</small>
              </span>
            </button>
          </li>
        ))}
      </Rail>
      {list.length > near.length && (
        <Button kind="quiet" onClick={() => setAll(!all)}>
          {all ? t('common.showLess') : t('common.showAll', { n: list.length })}
        </Button>
      )}
    </div>
  )
}
