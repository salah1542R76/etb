import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react'
import { GEAR_LESSONS, LESSONS } from '../core/lessons'
import { euros } from '../core/money'
import { fit, keySpec, kindLabel, priceOf, search, type Found } from '../core/search'
import { useReveal } from '../state/access'
import { useWorkspace } from '../state/workspace'
import { Price, StoreName } from './controls'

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

  // Sur téléphone le clavier cache le bas du volet : le champ monte en haut pour laisser voir les premiers résultats.
  useEffect(() => {
    if (query.trim() && document.activeElement === field.current) field.current?.scrollIntoView({ block: 'start' })
  }, [query])

  const pick = (item: Found) => {
    if ('category' in item) setGear(item.id)
    else setPart(item.id)
    setSaid(`${item.brand} ${item.name} est dans ta config.`)
  }

  return (
    <section className="seek" aria-labelledby={`${id}-t`}>
      <label id={`${id}-t`} htmlFor={id}>
        {first === 'pc' ? 'Chercher une pièce' : 'Chercher un article'}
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
        placeholder={first === 'pc' ? 'RTX 5070, 9800X3D, Corsair 32 Go…' : 'Souris Logitech, écran 27 OLED…'}
        aria-describedby={`${id}-h`}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setSaid('')
        }}
      />
      <p id={`${id}-h`} className="note">
        Par marque, modèle ou type. Prix dans tes magasins cochés{first === 'pc' ? ', compatibilité vérifiée avec ta config' : ''}.
      </p>
      <p className="visually-hidden" role="status">
        {said || (typed ? (result.items.length ? `${result.count} résultat${result.count > 1 ? 's' : ''}` : 'Aucun résultat') : '')}
      </p>
      {typed && result.items.length === 0 && <p className="note">Rien trouvé pour « {typed} ». Essaie une marque ou un modèle, par exemple « RTX 5060 », « Ryzen 7 » ou « Corsair ».</p>}
      {typed && result.items.length > 0 && !result.exact && <p className="note">Rien ne correspond à tous les mots de « {typed} ». Les plus proches :</p>}
      {result.items.length > 0 && (
        <ul className="swaps seek__list" aria-label="Résultats">
          {result.items.map((item) => (
            <Result key={item.id} item={item} onPick={pick} />
          ))}
        </ul>
      )}
      {result.count > result.items.length && <p className="note">{result.count} articles trouvés, les {result.items.length} plus proches sont affichés. Précise pour voir les autres.</p>}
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
            {outside ? 'Pas vendu dans tes magasins cochés.' : status.text}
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
    if (prefs.owned?.[item.category]) return { text: 'Tu as déjà cet accessoire. Pour en changer, modifie « J’ai déjà des pièces » à l’étape Besoin.', blocked: true }
    const line = gear.lines.find((l) => l.category === item.category)
    // Un article choisi à la main se montre, celui proposé par Établi reste masqué tant que la section l'est.
    if (line?.item.id === item.id && (sees(item.category) || gearCustom[item.category] === item.id)) return { text: 'Déjà dans ton setup.', here: true }
    if (!categories.includes(item.category)) return { text: `Ajoute la catégorie ${GEAR_LESSONS[item.category].title} à ton setup.` }
    return { text: 'Remplace l’article actuel de cette catégorie.' }
  }
  const kind = item.kind
  // Déjà à toi : Établi ne la remplace pas.
  if (prefs.owned?.[kind]) return { text: 'Tu as déjà cette pièce. Pour en changer, modifie « J’ai déjà des pièces » à l’étape Besoin.', blocked: true }
  if (!result || result.state === 'non') return { text: 'Impossible avec tes réglages actuels.', blocked: true }
  if (result.state === 'ici') return sees(kind) || custom[kind] === item.id ? { text: 'Déjà dans ta config.', here: true } : { text: 'Compatible avec ta config.' }
  const total = sees(kind) ? ` Ta config passe à ${euros(result.build.total)}.` : ''
  if (result.state === 'ok') return { text: `Compatible avec ta config.${total}` }
  const also = result.also.map((k) => LESSONS[k].title.toLowerCase()).join(', ')
  // Le message nomme l'autre pièce : seulement si elle est déjà visible.
  const why = result.issue && result.issue.kinds.every((k) => sees(k)) ? `${result.issue.message} ` : ''
  return { text: `${why}Établi change aussi : ${also}.${total}` }
}
