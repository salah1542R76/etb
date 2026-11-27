import { useEffect, useMemo, useRef, useState } from 'react'
import { bestOffer } from '../core/composer'
import { gearOf } from '../core/gear'
import { pickGear, splitBudget, type GearLine } from '../core/gearpicker'
import { GEAR_LESSONS } from '../core/lessons'
import { CATEGORIES, type Category } from '../core/model'
import { euros } from '../core/money'
import { useReveal } from '../state/access'
import { useWorkspace } from '../state/workspace'
import { Assistant } from './assistant'
import { Button, Meter, Money, Price, StoreName, StorePick, Toggle } from './controls'
import { PartSearch } from './partsearch'
import { ScreenFilters, ScreenFit } from './screen'
import { OwnedGearRow } from './owned'
import { LockedRow, Unlock } from './wallet'

const MAX_CAP: Record<Category, number> = { ecran: 1400, clavier: 250, souris: 200, tapis: 80, casque: 300, micro: 300, webcam: 200, enceintes: 350, bureau: 600, chaise: 600, bras: 120, lampe: 150 }

export function SetupStep() {
  const { sees } = useReveal()
  const gear = useWorkspace((s) => s.gear)
  const prefs = useWorkspace((s) => s.prefs)
  const categories = useWorkspace((s) => s.categories)
  const toggle = useWorkspace((s) => s.toggleCategory)
  const setPrefs = useWorkspace((s) => s.setPrefs)
  const setStep = useWorkspace((s) => s.setStep)

  return (
    <div className="step">
      <header className="step__head">
        <h1 tabIndex={-1}>Ton setup, environ {euros(gear.total)}</h1>
        <p>Établi répartit le budget : d’abord l’écran et la chaise, puis le reste.</p>
        <Meter total={gear.total} budget={prefs.gearBudget} missing={gear.missing} />
      </header>

      {/* En haut : sur téléphone, les résultats restent visibles au-dessus du clavier. */}
      <PartSearch first="setup" />

      <section className="group">
        <Money label="Budget du setup" value={prefs.gearBudget} min={0} max={4000} onChange={(gearBudget) => setPrefs({ gearBudget })} />
        <details className="more">
          <summary>Choisir les catégories ({categories.length})</summary>
        <fieldset className="field">
          <legend className="visually-hidden">Ce qu’il te faut</legend>
          <div className="switches">
            {CATEGORIES.map((c) => (
              <Toggle key={c} label={GEAR_LESSONS[c].title} checked={categories.includes(c)} onChange={() => toggle(c)} />
            ))}
          </div>
        </fieldset>
        </details>
      </section>

      {/* Écran précis (ajout). */}
      {categories.includes('ecran') && <ScreenFilters />}

      <Unlock focus={['peripheriques', 'confort']} title="Débloque ton setup" />

      {gear.unavailable.length > 0 && (
        <p className="alert" role="status">
          Introuvable dans les magasins cochés : {gear.unavailable.map((c) => GEAR_LESSONS[c].title.toLowerCase()).join(', ')}.
        </p>
      )}
      {gear.lines.length === 0 ? (
        <p className="empty">Coche ce dont tu as besoin, Établi propose le meilleur article pour ton budget.</p>
      ) : (
        <ul className="rows">
          {gear.lines.map((line) => (
            line.owned ? <OwnedGearRow key={line.category} line={line} /> : <GearRow key={line.category} line={line} locked={!sees(line.category)} />
          ))}
        </ul>
      )}

      <ScreenFit />

      <Assistant label="Changer quelque chose" example="Une souris sans fil à moins de 60 €" />

      <div className="step__foot">
        <Button kind="primary" onClick={() => setStep('3d')}>
          Visiter en 3D
        </Button>
      </div>
    </div>
  )
}

function GearRow({ line, locked }: { line: GearLine; locked: boolean }) {
  return locked ? <LockedRow label={GEAR_LESSONS[line.category].title} /> : <OpenGearRow line={line} />
}

function OpenGearRow({ line }: { line: GearLine }) {
  const { category, item } = line
  const open = useWorkspace((s) => s.focus === category)
  const hovered = useWorkspace((s) => s.hover === category)
  const chosen = useWorkspace((s) => s.gearCustom[category] === item.id)
  const look = useWorkspace((s) => s.look)
  const point = useWorkspace((s) => s.point)
  const row = useRef<HTMLLIElement>(null)

  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }, [open])

  return (
    <li ref={row} className="row" data-open={open || undefined} data-hover={hovered || undefined} onPointerEnter={() => point(category)} onPointerLeave={() => point(null)}>
      <button type="button" className="row__main" aria-expanded={open} onClick={() => look(open ? null : category)}>
        <span className="row__kind">{GEAR_LESSONS[category].title}</span>
        <span className="row__name">
          {item.brand} {item.name}
        </span>
        <span className="row__why">{chosen ? 'Ton choix' : item.why}</span>
        <span className="row__more">{open ? 'Fermer' : 'Comprendre ou changer'}</span>
      </button>
      <div className="row__side">
        <Price value={line.price} basis={line.basis} />
        {line.price > 0 && <StoreName store={line.store} />}
      </div>
      {open && <GearDetail line={line} />}
    </li>
  )
}

function GearDetail({ line }: { line: GearLine }) {
  const { category, item } = line
  const prefs = useWorkspace((s) => s.prefs)
  const caps = useWorkspace((s) => s.caps)
  const categories = useWorkspace((s) => s.categories)
  const choice = useWorkspace((s) => s.choice)
  const setCap = useWorkspace((s) => s.setCap)
  const setGear = useWorkspace((s) => s.setGear)
  const [all, setAll] = useState(false)
  const lesson = GEAR_LESSONS[category]
  const share = splitBudget(prefs.gearBudget, categories)[category] ?? 100
  const budget = caps[category] ?? Math.max(Math.round(line.price), share)
  const picks = useMemo(() => pickGear(category, budget, prefs, choice), [category, budget, prefs, choice])
  const everything = useMemo(
    () =>
      gearOf(category)
        .flatMap((g) => {
          const offer = bestOffer(g, prefs.stores, choice[g.id])
          return offer ? [{ item: g, offer }] : []
        })
        .sort((a, b) => a.offer.price - b.offer.price),
    [category, prefs.stores, choice],
  )

  return (
    <div className="detail">
      <p>{lesson.role}</p>
      <p className="detail__image">{lesson.look}</p>
      <ul className="facts">
        {item.facts.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <StorePick item={item} store={line.store} />
      <Money label={`Budget pour ${lesson.title.toLowerCase()}`} value={budget} min={5} max={MAX_CAP[category]} step={5} onChange={(n) => setCap(category, n)} />
      <h3>Pour ce budget</h3>
      <ul className="swaps">
        {picks.map((p) => (
          <li key={p.item.id}>
            <button type="button" data-sound="win" aria-current={p.item.id === item.id || undefined} onClick={() => setGear(p.item.id)}>
              <span>
                {p.item.brand} {p.item.name}
                <small>{p.label}</small>
              </span>
              <Price value={p.offer.price} basis={p.offer.basis} />
            </button>
          </li>
        ))}
      </ul>
      {all && (
        <ul className="swaps">
          {everything.map((x) => (
            <li key={x.item.id}>
              <button type="button" data-sound="win" aria-current={x.item.id === item.id || undefined} onClick={() => setGear(x.item.id)}>
                <span>
                  {x.item.brand} {x.item.name}
                  <small>{x.item.facts.join(', ')}</small>
                </span>
                <Price value={x.offer.price} basis={x.offer.basis} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button kind="quiet" onClick={() => setAll(!all)}>
        {all ? 'Montrer moins' : `Montrer les ${everything.length}`}
      </Button>
    </div>
  )
}
