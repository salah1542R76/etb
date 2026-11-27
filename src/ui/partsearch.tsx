import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react'
import { GEAR_LESSONS, LESSONS } from '../core/lessons'
import { euros } from '../core/money'
import { fit, keySpec, kindLabel, priceOf, search, type Found } from '../core/search'
import { useReveal } from '../state/access'
import { useWorkspace } from '../state/workspace'
import { Price, StoreName } from './controls'
import { t as tr } from '../i18n'
import { useT } from '../i18n/react'

/** Chercher une pièce ou un accessoire par son nom, voir son prix, la mettre dans la config d'un geste. */
export function PartSearch({ first }: { first: 'pc' | 'setup' }) {
  const id = useId()
  const [text, setText] = useState('')
  const [said, setSaid] = useState('')
  // Le champ reste vif pendant que la liste se recalcule.
  const query = useDeferredValue(text)
  const result = useMemo(() => search(query, first), [query, first])
  const setPart = useWorkspace((s) => s.setPart)
  const setGear = useWorkspace((s) => s.setGear)
  const typed = query.trim()
  const field = useRef<HTMLInputElement>(null)
  const t = useT()

  // Sur téléphone le clavier cache le bas du volet : le champ monte en haut pour laisser voir les premiers résultats.
  useEffect(() => {
    if (query.trim() && document.activeElement === field.current) field.current?.scrollIntoView({ block: 'start' })
  }, [query])

  const pick = (item: Found) => {
    if ('category' in item) setGear(item.id)
    else setPart(item.id)
    setSaid(t('search.added', { name: `${item.brand} ${item.name}` }))
  }

  return (
    <section className="seek" aria-labelledby={`${id}-t`}>
      <label id={`${id}-t`} htmlFor={id}>
        {first === 'pc' ? t('search.part') : t('search.item')}
      </label>
      <input
        ref={field}
        id={id}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        placeholder={first === 'pc' ? t('search.partExample') : t('search.itemExample')}
        aria-describedby={`${id}-h`}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setSaid('')
        }}
      />
      <p id={`${id}-h`} className="note">
        {first === 'pc' ? t('search.hintPc') : t('search.hint')}
      </p>
      <p className="visually-hidden" role="status">
        {said || (typed ? (result.items.length ? t('search.count', { n: result.count }) : t('search.none')) : '')}
      </p>
      {typed && result.items.length === 0 && <p className="note">{t('search.nothing', { q: typed })}</p>}
      {typed && result.items.length > 0 && !result.exact && <p className="note">{t('search.closest', { q: typed })}</p>}
      {result.items.length > 0 && (
        <ul className="swaps seek__list" aria-label={t('search.results')}>
          {result.items.map((item) => (
            <Result key={item.id} item={item} onPick={pick} />
          ))}
        </ul>
      )}
      {result.count > result.items.length && <p className="note">{t('search.more', { n: result.count, shown: result.items.length })}</p>}
    </section>
  )
}

function Result({ item, onPick }: { item: Found; onPick: (item: Found) => void }) {
  const stores = useWorkspace((s) => s.prefs.stores)
  const choice = useWorkspace((s) => s.choice)
  const { offer, outside } = useMemo(() => priceOf(item, stores, choice), [item, stores, choice])
  const status = useStatus(item)
  const off = outside || status.blocked
  return (
    <li>
      <button type="button" data-sound="win" disabled={off || undefined} aria-current={status.here || undefined} onClick={() => onPick(item)}>
        <span>
          {item.brand} {item.name}
          <small>
            {kindLabel(item)}, {keySpec(item)}
          </small>
          <small className="seek__fit" data-bad={off || undefined}>
            {outside ? tr('search.outside') : status.text}
          </small>
        </span>
        {offer && (
          <span className="seek__price">
            <Price value={offer.price} basis={offer.basis} />
            {offer.price > 0 && <StoreName store={offer.store} />}
          </span>
        )}
      </button>
    </li>
  )
}

/** Ce qui se passe si on prend cet article. Une pièce encore masquée par le paiement n'est jamais nommée. */
function useStatus(item: Found): { text: string; here?: boolean; blocked?: boolean } {
  const { sees } = useReveal()
  const build = useWorkspace((s) => s.build)
  const prefs = useWorkspace((s) => s.prefs)
  const choice = useWorkspace((s) => s.choice)
  const custom = useWorkspace((s) => s.custom)
  const gear = useWorkspace((s) => s.gear)
  const gearCustom = useWorkspace((s) => s.gearCustom)
  const categories = useWorkspace((s) => s.categories)
  const result = useMemo(() => ('category' in item ? undefined : fit(build, prefs, item, choice)), [item, build, prefs, choice])

  if ('category' in item) {
    if (prefs.owned?.[item.category]) return { text: tr('search.ownedItem'), blocked: true }
    const line = gear.lines.find((l) => l.category === item.category)
    // Un article choisi à la main se montre, celui proposé par Établi reste masqué tant que la section l'est.
    if (line?.item.id === item.id && (sees(item.category) || gearCustom[item.category] === item.id)) return { text: tr('search.inSetup'), here: true }
    if (!categories.includes(item.category)) return { text: tr('search.addCategory', { name: GEAR_LESSONS[item.category].title }) }
    return { text: tr('search.replaces') }
  }
  const kind = item.kind
  // Déjà à toi : Établi ne la remplace pas.
  if (prefs.owned?.[kind]) return { text: tr('search.ownedPart'), blocked: true }
  if (!result || result.state === 'non') return { text: tr('search.impossible'), blocked: true }
  if (result.state === 'ici') return sees(kind) || custom[kind] === item.id ? { text: tr('search.inBuild'), here: true } : { text: tr('search.compatible') }
  const total = sees(kind) ? tr('search.newTotal', { total: euros(result.build.total) }) : ''
  if (result.state === 'ok') return { text: `${tr('search.compatible')}${total}` }
  const also = result.also.map((k) => LESSONS[k].title.toLowerCase()).join(', ')
  // Le message nomme l'autre pièce : seulement si elle est déjà visible.
  const why = result.issue && result.issue.kinds.every((k) => sees(k)) ? `${result.issue.message} ` : ''
  return { text: `${why}${tr('search.alsoChanges', { list: also })}${total}` }
}
