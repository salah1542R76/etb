import { useDeferredValue, useEffect, useId, useMemo, useState } from 'react'
import type { GearLine, GearBuild } from '../core/gearpicker'
import { GEAR_LESSONS, LESSONS, partFacts } from '../core/lessons'
import { CATEGORIES, KINDS, isKind, type Build, type Category, type Kind, type Line } from '../core/model'
import { OWNED_DEFAULT, genericOptions, isGeneric, ownedGear, ownedPart, ownedParts, readGeneric, type OwnedKey } from '../core/owned'
import { ownedIssues, ownedLimits } from '../core/ownedcheck'
import { search, type Found } from '../core/search'
import { useWorkspace } from '../state/workspace'
import { Button, Toggle } from './controls'

/** Mode « J'ai déjà des composants » : ce qu'on coche ici coûte 0 € et sort de la liste d'achat. */

const title = (key: OwnedKey) => (isKind(key) ? LESSONS[key].title : GEAR_LESSONS[key].title)
const named = (x: { brand: string; name: string }) => [x.brand, x.name].filter(Boolean).join(' ')
const resolve = (key: OwnedKey, id: string) => (isKind(key) ? ownedPart(key, id) : ownedGear(key, id))

const EXAMPLE: Record<OwnedKey, string> = {
  cpu: 'Ryzen 5 5600, i5-12400F…',
  cooler: 'Ventirad double tour, watercooling 240…',
  board: 'B550 micro-ATX, B650 DDR5…',
  ram: '16 Go DDR4, 32 Go DDR5…',
  gpu: 'RTX 3060 12 Go, RX 6700 XT…',
  ssd: 'SSD 1 To, 500 Go…',
  psu: 'Alimentation 650 W…',
  case: 'Boîtier ATX, micro-ATX…',
  ecran: '27 pouces 1440p, 24 pouces…',
  ...(Object.fromEntries(CATEGORIES.filter((c) => c !== 'ecran').map((c) => [c, 'Marque ou modèle'])) as Record<Exclude<Category, 'ecran'>, string>),
}

/** Les cases à cocher, à l'étape Besoin. Ouvert d'office quand on a déjà coché quelque chose. */
export function OwnedEditor() {
  const owned = useWorkspace((s) => s.prefs.owned) ?? {}
  const setOwned = useWorkspace((s) => s.setOwned)
  const count = Object.keys(owned).length
  const group = (keys: readonly OwnedKey[], legend: string) => (
    <fieldset className="field">
      <legend>{legend}</legend>
      <div className="switches">
        {keys.map((key) => (
          <div key={key} className="mine__item">
            <Toggle label={title(key)} checked={!!owned[key]} onChange={(on) => setOwned(key, on ? OWNED_DEFAULT[key] : undefined)} />
            {owned[key] && <OwnedPick ownedKey={key} id={owned[key]} />}
          </div>
        ))}
      </div>
    </fieldset>
  )
  return (
    <details className="group more mine" open={count > 0 || undefined}>
      <summary>J’ai déjà des pièces{count ? ` (${count})` : ''}</summary>
      <p className="note">Coche ce que tu as déjà. Établi construit le reste autour et vérifie que tout va ensemble. Ces pièces comptent 0 € et sortent de la liste d’achat.</p>
      {group(KINDS, 'Pour le PC')}
      {group(CATEGORIES, 'Pour le setup')}
    </details>
  )
}

/** Préciser une pièce : son modèle exact dans le catalogue, ou une description qui suffit à vérifier la compatibilité. */
function OwnedPick({ ownedKey, id }: { ownedKey: OwnedKey; id: string }) {
  const field = useId()
  const setOwned = useWorkspace((s) => s.setOwned)
  const [text, setText] = useState('')
  const query = useDeferredValue(text)
  const now = resolve(ownedKey, id)
  const generic = isGeneric(id)
  const options = genericOptions(ownedKey)
  const found = useMemo(() => {
    if (!query.trim()) return []
    const same = (x: Found) => ('category' in x ? x.category === ownedKey : x.kind === ownedKey)
    return search(query, isKind(ownedKey) ? 'pc' : 'setup', 400).items.filter(same).slice(0, 5)
  }, [query, ownedKey])
  const guess = query.trim() ? readGeneric(ownedKey, query) : undefined
  const guessed = guess ? resolve(ownedKey, guess) : undefined
  const pick = (next: string) => {
    setOwned(ownedKey, next)
    setText('')
  }

  return (
    <div className="mine__pick">
      <p className="mine__now">
        <strong>{now ? named(now) : title(ownedKey)}</strong>
        {generic && isKind(ownedKey) && now && <small>{now.why}</small>}
      </p>
      {options.length > 1 && (
        <label className="mine__field">
          <span>Type</span>
          <select value={generic ? id : ''} onChange={(e) => e.target.value && pick(e.target.value)}>
            {!generic && <option value="">Modèle exact choisi</option>}
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="mine__field" htmlFor={field}>
        <span>Modèle exact ou description</span>
      </label>
      <input id={field} className="mine__input" type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} placeholder={EXAMPLE[ownedKey]} value={text} onChange={(e) => setText(e.target.value)} />
      {query.trim() && (
        <ul className="swaps" aria-label={`Propositions pour ${title(ownedKey).toLowerCase()}`}>
          {guessed && guess !== id && (
            <li>
              <button type="button" onClick={() => pick(guess!)}>
                <span>
                  {named(guessed)}
                  <small>D’après ta description</small>
                </span>
              </button>
            </li>
          )}
          {found.map((x) => (
            <li key={x.id}>
              <button type="button" aria-current={x.id === id || undefined} onClick={() => pick(x.id)}>
                <span>
                  {named(x)}
                  <small>Modèle exact</small>
                </span>
              </button>
            </li>
          ))}
          {!guessed && !found.length && (
            <li className="note" role="status">
              Rien de reconnu. Choisis le type le plus proche dans la liste, ou écris la marque et le modèle.
            </li>
          )}
        </ul>
      )}
    </div>
  )
}

/** À l'étape PC : ce qui ne va pas avec les pièces à toi, et ce qui les bride. */
export function OwnedNotes() {
  const build = useWorkspace((s) => s.build)
  const prefs = useWorkspace((s) => s.prefs)
  const setStep = useWorkspace((s) => s.setStep)
  const mine = KINDS.filter((k) => ownedParts(prefs)[k])
  const problems = useMemo(() => ownedIssues(build, prefs), [build, prefs])
  const [tips, setTips] = useState<string[]>([])
  // Recompose une config par pièce testée : après l'affichage, et seulement si les réglages ne bougent plus.
  useEffect(() => {
    setTips([])
    const t = setTimeout(() => setTips(ownedLimits(prefs)), 400)
    return () => clearTimeout(t)
  }, [prefs])
  if (!mine.length) return null
  return (
    <section className="mine__notes" aria-label="Pièces déjà à toi">
      <p className="note">
        {mine.length === 1 ? 'Une pièce est déjà à toi' : `${mine.length} pièces sont déjà à toi`} : comptée{mine.length > 1 ? 's' : ''} 0 €, hors budget et hors liste d’achat.
      </p>
      {problems.length > 0 && (
        <div className="alert" role="status">
          <p>Avec tes pièces, il y a un souci :</p>
          <ul className="mine__list">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {tips.map((t) => (
        <p key={t} className="note mine__tip">
          {t}
        </p>
      ))}
      <Button kind="quiet" onClick={() => setStep('besoin')}>
        Changer ce que j’ai déjà
      </Button>
    </section>
  )
}

/** Une ligne « déjà à toi » : pas de prix, pas de remplacement, ses caractéristiques quand on l'ouvre. */
function MineRow({ focus, back, kindTitle, name, why, facts }: { focus: Kind | Category; back: 'pc' | null; kindTitle: string; name: string; why: string; facts: string[] }) {
  const open = useWorkspace((s) => s.focus === focus)
  const look = useWorkspace((s) => s.look)
  return (
    <li className="row row--mine" data-open={open || undefined}>
      <button type="button" className="row__main" aria-expanded={open} onClick={() => look(open ? back : focus)}>
        <span className="row__kind">{kindTitle}</span>
        <span className="row__name">{name}</span>
        <span className="row__why">{why}</span>
        <span className="row__more">{open ? 'Fermer' : 'Voir'}</span>
      </button>
      <div className="row__side">
        <span className="price mine__tag">Déjà à toi</span>
      </div>
      {open && (
        <div className="detail">
          {facts.length > 0 && (
            <ul className="facts">
              {facts.map((f) => (
                <li key={f}>{f}</li>
              ))}
            </ul>
          )}
          <p className="note">Pour la changer, modifie « J’ai déjà des pièces » à l’étape Besoin.</p>
        </div>
      )}
    </li>
  )
}

export function OwnedRow({ line }: { line: Line }) {
  const parts = useWorkspace((s) => s.build.parts)
  const kind = line.part.kind
  return <MineRow focus={kind} back="pc" kindTitle={LESSONS[kind].title} name={named(line.part)} why={isGeneric(line.part.id) ? line.part.why : 'Ta pièce.'} facts={partFacts(parts, kind)} />
}

export function OwnedGearRow({ line }: { line: GearLine }) {
  return <MineRow focus={line.category} back={null} kindTitle={GEAR_LESSONS[line.category].title} name={named(line.item)} why={isGeneric(line.item.id) ? 'Modèle non précisé.' : 'Ton modèle.'} facts={line.item.facts} />
}

/** Tout ce qui est déjà à toi, dans l'ordre de la config : pour l'étape Achat et la liste copiée. */
export function ownedList(build: Build, gear: GearBuild): { role: string; name: string }[] {
  return [
    ...build.lines.filter((l) => l.owned).map((l) => ({ role: LESSONS[l.part.kind].title, name: named(l.part) })),
    ...gear.lines.filter((l) => l.owned).map((l) => ({ role: GEAR_LESSONS[l.category].title, name: named(l.item) })),
  ]
}

export function OwnedList() {
  const build = useWorkspace((s) => s.build)
  const gear = useWorkspace((s) => s.gear)
  const list = ownedList(build, gear)
  if (!list.length) return null
  return (
    <section className="shop">
      <h2>Déjà à toi</h2>
      <p className="note">Rien à acheter : ces pièces sont comptées dans la config, pas dans le prix.</p>
      <ul className="rows">
        {list.map((x) => (
          <li key={x.role} className="row row--buy row--mine">
            <div className="row__main">
              <span className="row__kind">{x.role}</span>
              <span className="row__name">{x.name}</span>
            </div>
            <div className="row__side">
              <span className="price mine__tag">Déjà à toi</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
