import { useDeferredValue, useEffect, useId, useMemo, useState } from 'react'
import type { GearLine, GearBuild } from '../core/gearpicker'
import { GEAR_LESSONS, LESSONS, partFacts } from '../core/lessons'
import { CATEGORIES, KINDS, isKind, type Build, type Category, type Kind, type Line } from '../core/model'
import { OWNED_DEFAULT, genericOptions, isGeneric, ownedGear, ownedPart, ownedParts, readGeneric, type OwnedKey } from '../core/owned'
import { ownedIssues, ownedLimits } from '../core/ownedcheck'
import { search, type Found } from '../core/search'
import { useWorkspace } from '../state/workspace'
import { Button, Toggle } from './controls'
import { t as tr, type Key } from '../i18n'
import { useLang, useT } from '../i18n/react'

/** Mode « J'ai déjà des composants » : ce qu'on coche ici coûte 0 € et sort de la liste d'achat. */

const title = (key: OwnedKey) => (isKind(key) ? LESSONS[key].title : GEAR_LESSONS[key].title)
const named = (x: { brand: string; name: string }) => [x.brand, x.name].filter(Boolean).join(' ')
const resolve = (key: OwnedKey, id: string) => (isKind(key) ? ownedPart(key, id) : ownedGear(key, id))

const EXAMPLE: Record<OwnedKey, Key> = {
  cpu: 'owned.ex.cpu',
  cooler: 'owned.ex.cooler',
  board: 'owned.ex.board',
  ram: 'owned.ex.ram',
  gpu: 'owned.ex.gpu',
  ssd: 'owned.ex.ssd',
  psu: 'owned.ex.psu',
  case: 'owned.ex.case',
  ecran: 'owned.ex.ecran',
  ...(Object.fromEntries(CATEGORIES.filter((c) => c !== 'ecran').map((c) => [c, 'owned.ex.brand'])) as Record<Exclude<Category, 'ecran'>, Key>),
}

/** Les cases à cocher, à l'étape Besoin. Ouvert d'office quand on a déjà coché quelque chose. */
export function OwnedEditor() {
  const owned = useWorkspace((s) => s.prefs.owned) ?? {}
  const setOwned = useWorkspace((s) => s.setOwned)
  const count = Object.keys(owned).length
  const t = useT()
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
      <summary>
        {t('owned.title')}
        {count ? ` (${count})` : ''}
      </summary>
      <p className="note">{t('owned.note')}</p>
      {group(KINDS, t('owned.forPc'))}
      {group(CATEGORIES, t('owned.forSetup'))}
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
  const t = useT()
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
          <span>{t('owned.type')}</span>
          <select value={generic ? id : ''} onChange={(e) => e.target.value && pick(e.target.value)}>
            {!generic && <option value="">{t('owned.exactChosen')}</option>}
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="mine__field" htmlFor={field}>
        <span>{t('owned.exactOrDesc')}</span>
      </label>
      <input id={field} className="mine__input" type="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} placeholder={t(EXAMPLE[ownedKey])} value={text} onChange={(e) => setText(e.target.value)} />
      {query.trim() && (
        <ul className="swaps" aria-label={t('owned.suggestions', { title: title(ownedKey).toLowerCase() })}>
          {guessed && guess !== id && (
            <li>
              <button type="button" onClick={() => pick(guess!)}>
                <span>
                  {named(guessed)}
                  <small>{t('owned.fromDesc')}</small>
                </span>
              </button>
            </li>
          )}
          {found.map((x) => (
            <li key={x.id}>
              <button type="button" aria-current={x.id === id || undefined} onClick={() => pick(x.id)}>
                <span>
                  {named(x)}
                  <small>{t('owned.exact')}</small>
                </span>
              </button>
            </li>
          ))}
          {!guessed && !found.length && (
            <li className="note" role="status">
              {t('owned.nothing')}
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
  const t = useT()
  const lang = useLang()
  // Recompose une config par pièce testée : après l'affichage, et seulement si les réglages ne bougent plus.
  useEffect(() => {
    setTips([])
    const id = setTimeout(() => setTips(ownedLimits(prefs)), 400)
    return () => clearTimeout(id)
  }, [prefs, lang])
  if (!mine.length) return null
  return (
    <section className="mine__notes" aria-label={t('owned.notesLabel')}>
      <p className="note">{t('owned.count', { n: mine.length })}</p>
      {problems.length > 0 && (
        <div className="alert" role="status">
          <p>{t('owned.problem')}</p>
          <ul className="mine__list">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {tips.map((tip) => (
        <p key={tip} className="note mine__tip">
          {tip}
        </p>
      ))}
      <Button kind="quiet" onClick={() => setStep('besoin')}>
        {t('owned.change')}
      </Button>
    </section>
  )
}

/** Une ligne « déjà à toi » : pas de prix, pas de remplacement, ses caractéristiques quand on l'ouvre. */
function MineRow({ focus, back, kindTitle, name, why, facts }: { focus: Kind | Category; back: 'pc' | null; kindTitle: string; name: string; why: string; facts: string[] }) {
  const open = useWorkspace((s) => s.focus === focus)
  const look = useWorkspace((s) => s.look)
  const t = useT()
  return (
    <li className="row row--mine" data-open={open || undefined}>
      <button type="button" className="row__main" aria-expanded={open} onClick={() => look(open ? back : focus)}>
        <span className="row__kind">{kindTitle}</span>
        <span className="row__name">{name}</span>
        <span className="row__why">{why}</span>
        <span className="row__more">{open ? t('common.close') : t('owned.see')}</span>
      </button>
      <div className="row__side">
        <span className="price mine__tag">{t('owned.mine')}</span>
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
          <p className="note">{t('owned.howChange')}</p>
        </div>
      )}
    </li>
  )
}

export function OwnedRow({ line }: { line: Line }) {
  const parts = useWorkspace((s) => s.build.parts)
  const kind = line.part.kind
  return <MineRow focus={kind} back="pc" kindTitle={LESSONS[kind].title} name={named(line.part)} why={isGeneric(line.part.id) ? line.part.why : tr('owned.yourPart')} facts={partFacts(parts, kind)} />
}

export function OwnedGearRow({ line }: { line: GearLine }) {
  return <MineRow focus={line.category} back={null} kindTitle={GEAR_LESSONS[line.category].title} name={named(line.item)} why={isGeneric(line.item.id) ? tr('owned.unspecified') : tr('owned.yourModel')} facts={line.item.facts} />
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
  const t = useT()
  if (!list.length) return null
  return (
    <section className="shop">
      <h2>{t('owned.mine')}</h2>
      <p className="note">{t('owned.listNote')}</p>
      <ul className="rows">
        {list.map((x) => (
          <li key={x.role} className="row row--buy row--mine">
            <div className="row__main">
              <span className="row__kind">{x.role}</span>
              <span className="row__name">{x.name}</span>
            </div>
            <div className="row__side">
              <span className="price mine__tag">{t('owned.mine')}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
