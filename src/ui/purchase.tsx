import { useState } from 'react'
import { GEAR_LESSONS, LESSONS } from '../core/lessons'
import { PRICE_DATE, STORES, type Basis, type Category, type Item, type Kind, type Store } from '../core/model'
import { euros, signedEuros } from '../core/money'
import { STORE_INFO, searchUrl } from '../core/stores'
import { useReveal } from '../state/access'
import { priceKey, useRemote, type TodayCheck } from '../state/remote'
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
        <TodayAll buys={buys} />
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
                <BuyRow key={b.item.id} buy={b} />
              ))}
            </ul>
          </section>
        )
      })}

      <OwnedList />
    </div>
  )
}

function BuyRow({ buy }: { buy: Buy }) {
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
        </span>
      </div>
      <div className="row__side">
        <Price value={price} basis={basis} />
      </div>
      <TodayPrices itemId={item.id} catalog={price} quiet />
    </li>
  )
}

/* ===== Prix du jour (server/prices) ===== */

const NO_SOURCE = 'Prix du jour indisponibles : aucune source de prix n’est branchée.'
const STOCK = { en_stock: 'en stock', rupture: 'en rupture', inconnue: 'disponibilité non disponible' } as const
const SILENT = { ok: '', panne: 'en panne', delai: 'sans réponse à temps' } as const
// Un prix de magasin se lit au centime près, contrairement aux repères du catalogue.
const cents = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' })

const when = (iso: string) => {
  const d = new Date(iso)
  return `le ${d.toLocaleDateString('fr-FR')} à ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

/** Vérifie tous les articles visibles d'un coup, puis donne le total au meilleur prix trouvé. */
function TodayAll({ buys }: { buys: Buy[] }) {
  const sources = useRemote((s) => s.prices)
  const stores = useWorkspace((s) => s.prefs.stores)
  const checks = useRemote((s) => s.checks)
  const checkAll = useRemote((s) => s.checkAll)
  if (sources === undefined || !buys.length) return null
  if (!sources.length) return <p className="note today__off">{NO_SOURCE} Les prix affichés sont ceux du catalogue, vus le {PRICE_DATE}.</p>
  const states = buys.map((b) => checks[priceKey(b.item.id, stores)])
  const busy = states.some((c) => c?.state === 'loading')
  const bests = states.flatMap((c) => {
    const best = c?.state === 'done' ? c.result.offers.find((o) => o.url === c.result.best) : undefined
    return best?.price != null ? [best.price] : []
  })
  const done = states.filter((c) => c?.state === 'done' || c?.state === 'error').length
  const plural = (n: number) => (n > 1 ? 's' : '')
  return (
    <div className="today today--all">
      <Button onClick={() => !busy && void checkAll(buys.map((b) => b.item.id), stores)} disabled={busy}>
        {busy ? `Vérification… ${done} sur ${buys.length}` : `Vérifier les prix du jour (${buys.length} article${plural(buys.length)})`}
      </Button>
      <p className="note" role="status">
        {!busy &&
          done > 0 &&
          (bests.length
            ? `Meilleur prix du jour trouvé pour ${bests.length} article${plural(bests.length)} sur ${buys.length} : ${cents.format(bests.reduce((n, p) => n + p, 0))} pour ce${bests.length > 1 ? 'ux-là' : 'lui-là'}.${bests.length < buys.length ? ' Les autres : prix non disponible.' : ''}`
            : 'Aucun prix du jour trouvé : donnée non disponible. Les prix du catalogue restent le repère.')}
      </p>
      <p className="note">Sources : {sources.join(', ')}. Chaque article vérifié compte dans la limite d’appels du site.</p>
    </div>
  )
}

/** Bouton et résultats pour un article. `quiet` : rien quand aucune source n'est branchée (l'étape Achat le dit déjà une fois). */
export function TodayPrices({ itemId, catalog, quiet }: { itemId: string; catalog: number; quiet?: boolean }) {
  const sources = useRemote((s) => s.prices)
  const stores = useWorkspace((s) => s.prefs.stores)
  const check = useRemote((s) => s.checks[priceKey(itemId, stores)])
  const run = useRemote((s) => s.checkPrices)
  if (sources === undefined) return null
  if (!sources.length) return quiet ? null : <p className="note today__off">{NO_SOURCE} Prix du catalogue vu le {PRICE_DATE}.</p>
  const loading = check?.state === 'loading'
  return (
    <div className="today">
      <button type="button" className="link today__go" aria-disabled={loading} onClick={() => !loading && void run(itemId, stores)}>
        {loading ? 'Vérification en cours…' : check?.state === 'done' ? 'Vérifier à nouveau' : 'Vérifier les prix du jour'}
      </button>
      <div role="status">
        {check?.state === 'error' && <p className="note">{check.message}</p>}
        {check?.state === 'done' && <TodayResult result={check.result} catalog={catalog} />}
      </div>
    </div>
  )
}

function TodayResult({ result, catalog }: { result: TodayCheck; catalog: number }) {
  const partial = result.sources.some((s) => s.status !== 'ok')
  return (
    <>
      {result.offers.length === 0 ? (
        <p className="note">
          Aucun prix du jour trouvé : donnée non disponible. Le prix du catalogue ({euros(catalog)}, vu le {PRICE_DATE}) reste le repère.
        </p>
      ) : (
        <ul className="today__list">
          {result.offers.map((o) => {
            const best = o.url === result.best
            return (
              <li key={o.url} data-best={best || undefined}>
                <span className="today__top">
                  <strong>{o.price !== null ? cents.format(o.price) : 'prix non disponible'}</strong>
                  {best && <span className="today__tag">Meilleur prix</span>}
                </span>
                <a href={o.url} target="_blank" rel="noopener noreferrer">
                  {STORE_INFO[o.store].label} : {o.title}
                </a>
                <small>
                  {STOCK[o.availability]}
                  {o.price !== null && Math.round(o.price) !== Math.round(catalog) && `, ${signedEuros(o.price - catalog)} par rapport au catalogue`}
                </small>
              </li>
            )
          })}
        </ul>
      )}
      <p className="note today__when">
        Vérifié {when(result.checkedAt)}. Source{result.sources.length > 1 ? 's' : ''} : {result.sources.map((s) => (s.status === 'ok' ? s.label : `${s.label} (${SILENT[s.status]})`)).join(', ')}.
        {result.sources.some((s) => s.id === 'claude' && s.offers > 0) && ' Prix lus dans les résultats de recherche : confirme sur la page du magasin.'}
        {partial && result.offers.length > 0 && ' Résultat partiel : une source n’a pas répondu.'}
      </p>
    </>
  )
}
/* ===== Fin prix du jour ===== */
