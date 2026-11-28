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
import { Rail } from './rail'
import { Unlock } from './wallet'
import { locale, t as tr } from '../i18n'
import { useT } from '../i18n/react'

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
  const t = useT()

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
      setCopied(t('purchase.copyFail', { text }))
    }
  }

  const list = () =>
    [
      `${t('purchase.listHead', { total: euros(total), date: PRICE_DATE })}${hidden.length ? t('purchase.listHidden', { n: hidden.length }) : ''}`,
      ...STORES.flatMap((store) => {
        const here = buys.filter((b) => b.store === store)
        return here.length ? ['', STORE_INFO[store].label, ...here.map((b) => t('purchase.listLine', { role: b.role, name: `${b.item.brand} ${b.item.name}`, price: euros(b.price) }))] : []
      }),
      ...(mine.length ? ['', t('owned.mine'), ...mine.map((x) => t('purchase.listOwned', { role: x.role, name: x.name }))] : []),
      ...(FRAMED ? [] : ['', shareLink()]),
    ].join('\n')

  return (
    <div className="step">
      <header className="step__head">
        <h1 tabIndex={-1}>{t('purchase.title', { total: euros(total) })}</h1>
        <p>{t('purchase.lead', { date: PRICE_DATE })}</p>
        <div className="acts">
          <Button kind="primary" onClick={() => void copy(t('purchase.listCopied'), list())}>{t('purchase.copyList')}</Button>
          {!FRAMED && <Button onClick={() => void copy(t('common.linkCopied'), shareLink())}>{t('purchase.copyLink')}</Button>}
        </div>
        <p className="note" role="status">
          {copied}
        </p>
        {hidden.length > 0 && <p className="note">{t('purchase.onlyUnlocked')}</p>}
        <TodayAll buys={buys} />
      </header>

      {locked.length > 0 && (
        <Unlock
          focus={locked}
          title={t('purchase.unlockTitle')}
          blurb={t('purchase.unlockBlurb', { n: hidden.length, total: euros(hidden.reduce((n, b) => n + b.price, 0)) })}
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
            <Rail className="rows rail__track--cards">
              {here.map((b) => (
                <BuyRow key={b.item.id} buy={b} />
              ))}
            </Rail>
          </section>
        )
      })}

      <OwnedList />
    </div>
  )
}

function BuyRow({ buy }: { buy: Buy }) {
  const { item, role, store, price, basis } = buy
  const t = useT()
  return (
    <li className="row row--buy">
      <div className="row__main">
        <span className="row__kind">{role}</span>
        <span className="row__name">
          {item.brand} {item.name}
        </span>
        <span className="row__links">
          <a href={searchUrl(store, item.query, price * 1.15)} target="_blank" rel="noopener noreferrer">
            {t('common.searchOn', { store: STORE_INFO[store].label })}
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

const STOCK = { en_stock: 'today.inStock', rupture: 'today.outOfStock', inconnue: 'today.unknownStock' } as const
const SILENT = { panne: 'today.down', delai: 'today.late' } as const
// Un prix de magasin se lit au centime près, contrairement aux repères du catalogue.
const cents = { format: (n: number) => n.toLocaleString(locale(), { style: 'currency', currency: 'EUR' }) }

/** Le nom de la source de prix, traduit quand on le connaît (le serveur l'envoie en français). */
const sourceName = (label: string) => (label === 'Recherche web (Claude)' ? tr('today.sourceClaude') : label)

const when = (iso: string) => {
  const d = new Date(iso)
  return tr('today.when', { date: d.toLocaleDateString(locale()), time: d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) })
}

/** Vérifie tous les articles visibles d'un coup, puis donne le total au meilleur prix trouvé. */
function TodayAll({ buys }: { buys: Buy[] }) {
  const sources = useRemote((s) => s.prices)
  const stores = useWorkspace((s) => s.prefs.stores)
  const checks = useRemote((s) => s.checks)
  const checkAll = useRemote((s) => s.checkAll)
  const t = useT()
  if (sources === undefined || !buys.length) return null
  if (!sources.length) return <p className="note today__off">{t('today.offAll', { date: PRICE_DATE })}</p>
  const states = buys.map((b) => checks[priceKey(b.item.id, stores)])
  const busy = states.some((c) => c?.state === 'loading')
  const bests = states.flatMap((c) => {
    const best = c?.state === 'done' ? c.result.offers.find((o) => o.url === c.result.best) : undefined
    return best?.price != null ? [best.price] : []
  })
  const done = states.filter((c) => c?.state === 'done' || c?.state === 'error').length
  return (
    <div className="today today--all">
      <Button onClick={() => !busy && void checkAll(buys.map((b) => b.item.id), stores)} disabled={busy}>
        {busy ? t('today.checking', { done, total: buys.length }) : t('today.checkAll', { n: buys.length })}
      </Button>
      <p className="note" role="status">
        {!busy &&
          done > 0 &&
          (bests.length
            ? `${t('today.best', { n: bests.length, total: buys.length, sum: cents.format(bests.reduce((n, p) => n + p, 0)) })}${bests.length < buys.length ? t('today.others') : ''}`
            : t('today.none'))}
      </p>
      <p className="note">{t('today.sources', { list: sources.map(sourceName).join(', ') })}</p>
    </div>
  )
}

/** Bouton et résultats pour un article. `quiet` : rien quand aucune source n'est branchée (l'étape Achat le dit déjà une fois). */
export function TodayPrices({ itemId, catalog, quiet }: { itemId: string; catalog: number; quiet?: boolean }) {
  const sources = useRemote((s) => s.prices)
  const stores = useWorkspace((s) => s.prefs.stores)
  const check = useRemote((s) => s.checks[priceKey(itemId, stores)])
  const run = useRemote((s) => s.checkPrices)
  const t = useT()
  if (sources === undefined) return null
  if (!sources.length) return quiet ? null : <p className="note today__off">{t('today.offOne', { date: PRICE_DATE })}</p>
  const loading = check?.state === 'loading'
  return (
    <div className="today">
      <button type="button" className="link today__go" aria-disabled={loading} onClick={() => !loading && void run(itemId, stores)}>
        {loading ? t('today.loading') : check?.state === 'done' ? t('today.again') : t('today.check')}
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
  const t = useT()
  return (
    <>
      {result.offers.length === 0 ? (
        <p className="note">{t('today.noneOne', { price: euros(catalog), date: PRICE_DATE })}</p>
      ) : (
        <ul className="today__list">
          {result.offers.map((o) => {
            const best = o.url === result.best
            return (
              <li key={o.url} data-best={best || undefined}>
                <span className="today__top">
                  <strong>{o.price !== null ? cents.format(o.price) : t('today.noPrice')}</strong>
                  {best && <span className="today__tag">{t('today.bestTag')}</span>}
                </span>
                <a href={o.url} target="_blank" rel="noopener noreferrer">
                  {t('today.offer', { store: STORE_INFO[o.store].label, title: o.title })}
                </a>
                <small>
                  {t(STOCK[o.availability])}
                  {o.price !== null && Math.round(o.price) !== Math.round(catalog) && t('today.delta', { delta: signedEuros(o.price - catalog) })}
                </small>
              </li>
            )
          })}
        </ul>
      )}
      <p className="note today__when">
        {t('today.checked', { n: result.sources.length, when: when(result.checkedAt), list: result.sources.map((s) => (s.status === 'ok' ? sourceName(s.label) : `${sourceName(s.label)} (${t(SILENT[s.status])})`)).join(', ') })}
        {result.sources.some((s) => s.id === 'claude' && s.offers > 0) && t('today.fromSearch')}
        {partial && result.offers.length > 0 && t('today.partial')}
      </p>
    </>
  )
}
/* ===== Fin prix du jour ===== */
