import { useState } from 'react'
import { GEAR_LESSONS, LESSONS } from '../core/lessons'
import { PRICE_DATE, STORES, type Basis, type Category, type Item, type Kind, type Store } from '../core/model'
import { euros } from '../core/money'
import { STORE_INFO, searchUrl } from '../core/stores'
import { useReveal } from '../state/access'
import { searchKey, useRemote } from '../state/remote'
import { shareLink, useWorkspace } from '../state/workspace'
import { Button, Price } from './controls'
import { OwnedList, ownedList } from './owned'
import { Unlock } from './wallet'

/** Dans un cadre, l'adresse de la page n'est pas celle du site. */
const FRAMED = window.self !== window.top

interface Buy {
  item: Item
  role: string
  store: Store
  price: number
  basis: Basis
}

export function Purchase() {
  const build = useWorkspace((s) => s.build)
  const gear = useWorkspace((s) => s.gear)
  const [copied, setCopied] = useState<string>()
  const ai = useRemote((s) => s.ai)
  const { sees, locked } = useReveal()

  const every: (Buy & { id: Kind | Category })[] = [
    ...build.lines.filter((l) => l.price > 0).map((l) => ({ id: l.part.kind, item: l.part as Item, role: LESSONS[l.part.kind].title, store: l.store, price: l.price, basis: l.basis })),
    ...gear.lines.filter((l) => !l.owned).map((l) => ({ id: l.category, item: l.item as Item, role: GEAR_LESSONS[l.category].title, store: l.store, price: l.price, basis: l.basis })),
  ]
  const buys = every.filter((b) => sees(b.id))
  const hidden = every.filter((b) => !sees(b.id))
  const total = every.reduce((n, b) => n + b.price, 0)
  const mine = ownedList(build, gear)

  const copy = async (what: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(what)
    } catch {
      setCopied(`Copie impossible ici. ${text}`)
    }
  }

  const list = () =>
    [
      `Établi, ${euros(total)} environ (prix repères du ${PRICE_DATE})${hidden.length ? `, ${hidden.length} articles à débloquer` : ''}`,
      ...STORES.flatMap((store) => {
        const here = buys.filter((b) => b.store === store)
        return here.length ? ['', STORE_INFO[store].label, ...here.map((b) => `${b.role} : ${b.item.brand} ${b.item.name}, ${euros(b.price)}`)] : []
      }),
      ...(mine.length ? ['', 'Déjà à toi', ...mine.map((x) => `${x.role} : ${x.name}`)] : []),
      ...(FRAMED ? [] : ['', shareLink()]),
    ].join('\n')

  return (
    <div className="step">
      <header className="step__head">
        <h1 tabIndex={-1}>À acheter, environ {euros(total)}</h1>
        <p>Neuf : prix vus le {PRICE_DATE} chez plusieurs marchands, Amazon peut différer. Occasion et AliExpress : estimations.</p>
        <div className="acts">
          <Button kind="primary" onClick={() => void copy('Liste copiée.', list())}>Copier la liste</Button>
          {!FRAMED && <Button onClick={() => void copy('Lien copié.', shareLink())}>Copier le lien de ma config</Button>}
        </div>
        <p className="note" role="status">
          {copied}
        </p>
        {hidden.length > 0 && <p className="note">La liste copiée ne contient que ce qui est débloqué.</p>}
      </header>

      {locked.length > 0 && (
        <Unlock
          focus={locked}
          title="Débloque la liste d’achat complète"
          blurb={`${hidden.length} article${hidden.length > 1 ? 's' : ''} manque${hidden.length > 1 ? 'nt' : ''} encore ici, pour environ ${euros(hidden.reduce((n, b) => n + b.price, 0))}. Les liens pour les acheter se débloquent avec eux.`}
        />
      )}

      {STORES.map((store) => {
        const here = buys.filter((b) => b.store === store)
        if (!here.length) return null
        return (
          <section key={store} className="shop">
            <h2>
              {STORE_INFO[store].label}, {euros(here.reduce((n, b) => n + b.price, 0))}
            </h2>
            <p className="note">{STORE_INFO[store].advice}</p>
            <ul className="rows">
              {here.map((b) => (
                <BuyRow key={b.item.id} buy={b} ai={ai === true} />
              ))}
            </ul>
          </section>
        )
      })}

      <OwnedList />
    </div>
  )
}

function BuyRow({ buy, ai }: { buy: Buy; ai: boolean }) {
  const stores = useWorkspace((s) => s.prefs.stores)
  const search = useRemote((s) => s.search)
  const found = useRemote((s) => s.searches[searchKey(buy.item.id, stores)])
  const { item, role, store, price, basis } = buy
  return (
    <li className="row row--buy">
      <div className="row__main">
        <span className="row__kind">{role}</span>
        <span className="row__name">
          {item.brand} {item.name}
        </span>
        <span className="row__links">
          <a href={searchUrl(store, item.query, price * 1.15)} target="_blank" rel="noopener noreferrer">
            Chercher sur {STORE_INFO[store].label}
          </a>
          {ai && (
            <button type="button" className="link" aria-disabled={found?.state === 'loading'} onClick={() => found?.state !== 'loading' && void search(item.id, stores)}>
              {found?.state === 'loading' ? 'Claude cherche…' : 'Chercher les annonces'}
            </button>
          )}
        </span>
      </div>
      <div className="row__side">
        <Price value={price} basis={basis} />
      </div>
      {found?.state === 'error' && (
        <p className="note offers" role="status">
          {found.message}
        </p>
      )}
      {found?.state === 'done' && found.offers.length === 0 && (
        <p className="note offers" role="status">
          Aucune annonce fiable trouvée. Essaie le lien de recherche.
        </p>
      )}
      {found?.state === 'done' && found.offers.length > 0 && (
        <ul className="offers">
          {found.offers.map((o) => (
            <li key={o.url}>
              <a href={o.url} target="_blank" rel="noopener noreferrer">
                {o.title}
              </a>
              <span>
                {STORE_INFO[o.store].label}
                {o.price !== null && `, ${euros(o.price)} lu par Claude`}
              </span>
              {o.note && <small>{o.note}</small>}
            </li>
          ))}
        </ul>
      )}
    </li>
  )
}
