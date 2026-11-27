import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Estimate } from '../core/fps'
import type { Quality } from '../core/games'
import { cardPrice, compareCpu, compareFps, findCards, preselect, value, type CardPrice, type FpsRow } from '../core/gpucompare'
import { PRICE_DATE, type Gpu, type Resolution } from '../core/model'
import { euros } from '../core/money'
import { findPart } from '../core/parts'
import { STORE_INFO } from '../core/stores'
import { useReveal } from '../state/access'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { Button, Choice } from './controls'

const QUALITY_LABELS: Record<Quality, string> = { bas: 'Bas', moyen: 'Moyen', eleve: 'Élevé', ultra: 'Ultra' }
const RES_LABELS: Record<Resolution, string> = { '1080p': '1080p', '1440p': '1440p', '4k': '4K' }
const SHORT_LIMITS = { carte: '', processeur: 'limite processeur', plafond: 'plafond du jeu' } as const
const one = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
const euro1 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, minimumFractionDigits: 2 })

type Side = 'a' | 'b'

/** Le bouton du PC qui ouvre le comparateur. Le panneau n'est monté qu'ouvert : rien à calculer sinon. */
export function GpuCompareButton() {
  const [open, setOpen] = useState(false)
  return (
    <div className="gpucmp-open">
      <Button onClick={() => setOpen(true)}>Comparer deux cartes graphiques</Button>
      {open && <GpuCompare onClose={() => setOpen(false)} />}
    </div>
  )
}

/** Nom court pour les graphiques : la puce et sa mémoire ; la marque s'ajoute si les deux cartes ont la même puce. */
const short = (g: Gpu, other: Gpu) => (g.chip === other.chip && g.vram === other.vram && g.id !== other.id ? `${g.brand} ${g.chip}` : `${g.chip} ${g.vram} Go`)

function GpuCompare({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const parts = useWorkspace((s) => s.build.parts)
  const stores = useWorkspace((s) => s.prefs.stores)
  const wanted = useWorkspace((s) => s.prefs.resolution)
  const playQuality = usePlay((s) => s.quality)
  const { sees } = useReveal()
  // Ouvert sur la carte du PC (toujours visible dans l'aperçu) et celle d'au-dessus.
  const [first] = useState(() => preselect(parts.gpu))
  const [a, setA] = useState<Gpu>(first[0])
  const [b, setB] = useState<Gpu>(first[1])
  const [res, setRes] = useState<Resolution>(wanted)
  const [quality, setQuality] = useState<Quality>(playQuality)
  // Le processeur verrouillé ne doit pas se deviner : sans lui, on prend le processeur de test.
  const { cpu, own } = compareCpu(parts, sees('cpu'))

  useEffect(() => {
    const d = box.current
    if (d && !d.open) d.showModal()
  }, [])

  const rows = useMemo(() => compareFps(parts, cpu, a, b, res, quality), [parts, cpu, a, b, res, quality])
  const price = { a: cardPrice(a, stores), b: cardPrice(b, stores) }
  const worth = { a: value(rows, 'a', price.a?.price), b: value(rows, 'b', price.b?.price) }
  const names = { a: short(a, b), b: short(b, a) }

  return (
    <dialog ref={box} className="gpucmp" aria-labelledby={titleId} onClose={onClose} onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="gpucmp__in">
        <header className="gpucmp__head">
          <h2 id={titleId}>Comparer deux cartes graphiques</h2>
          <button type="button" className="gpucmp__close" onClick={() => box.current?.close()}>
            Fermer
          </button>
        </header>
        <p className="note">Deux cartes du catalogue, côte à côte : prix, consommation et images par seconde estimées, avec le même processeur.</p>

        <div className="gpucmp__pick">
          <CardPicker side="a" label="Première carte" value={a} onChange={setA} />
          <CardPicker side="b" label="Deuxième carte" value={b} onChange={setB} />
        </div>

        <table className="gpucmp__specs">
          <caption className="visually-hidden">Caractéristiques des deux cartes</caption>
          <thead>
            <tr>
              <td />
              <th scope="col" data-side="a">{names.a}</th>
              <th scope="col" data-side="b">{names.b}</th>
            </tr>
          </thead>
          <tbody>
            <Spec label="Nom complet" a={`${a.brand} ${a.name}`} b={`${b.brand} ${b.name}`} />
            <Spec label="Génération" a={a.arch ?? 'donnée indisponible'} b={b.arch ?? 'donnée indisponible'} />
            <Spec label="Mémoire" a={`${a.vram} Go`} b={`${b.vram} Go`} />
            <Spec label="Consommation" a={`${a.watts} W`} b={`${b.watts} W`} />
            <Spec label="Prix" a={priceText(price.a)} b={priceText(price.b)} />
          </tbody>
        </table>
        <p className="note">
          Consommation : puissance annoncée pour la puce, en jeu. Prix : meilleure offre dans tes magasins cochés, vue le {PRICE_DATE} ; l’occasion et les prix sans relevé sont des estimations.
        </p>

        <Choice<Resolution> label="Netteté de l’écran" value={res} onChange={setRes} options={(['1080p', '1440p', '4k'] as Resolution[]).map((r) => ({ value: r, label: RES_LABELS[r] }))} />
        <Choice<Quality> label="Qualité des images" value={quality} onChange={setQuality} options={(Object.keys(QUALITY_LABELS) as Quality[]).map((q) => ({ value: q, label: QUALITY_LABELS[q] }))} />

        <section className="gpucmp__block" aria-labelledby={`${titleId}-value`}>
          <h3 id={`${titleId}-value`}>Pour le prix</h3>
          {worth.a && worth.b ? (
            <>
              <p className="note">
                Moyenne sur les {worth.a.games} jeux chiffrés pour les deux cartes, en {RES_LABELS[res]}, réglage {QUALITY_LABELS[quality]}. Ce sont des estimations.
              </p>
              <Bars
                title="Images par seconde en moyenne"
                items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: worth[s]!.fps, text: `${Math.round(worth[s]!.fps)} images/s` }))}
              />
              <Bars
                title="Prix par image par seconde, moins c’est mieux"
                items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: worth[s]!.perFps ?? 0, text: worth[s]!.perFps ? euro1.format(worth[s]!.perFps!) : 'prix indisponible' }))}
              />
              <Bars
                title="Images par seconde pour 100 €"
                items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: worth[s]!.per100 ?? 0, text: worth[s]!.per100 ? `${one.format(worth[s]!.per100!)} images/s` : 'prix indisponible' }))}
              />
            </>
          ) : (
            <p className="note">Pas assez de jeux chiffrés pour les deux cartes à ce réglage pour comparer ce qu’elles rapportent.</p>
          )}
          <Bars
            title="Prix"
            items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: price[s]?.price ?? 0, text: price[s] ? euros(price[s]!.price) : 'donnée indisponible' }))}
          />
          <Bars title="Consommation, moins c’est mieux" items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: (s === 'a' ? a : b).watts, text: `${(s === 'a' ? a : b).watts} W` }))} />
        </section>

        <section className="gpucmp__block" aria-labelledby={`${titleId}-fps`}>
          <h3 id={`${titleId}-fps`}>
            Images par seconde, {RES_LABELS[res]}, réglage {QUALITY_LABELS[quality]}
          </h3>
          <p className="note">
            {own ? `Avec le processeur de ton PC, ${cpu.name}.` : `Avec un ${cpu.name}, le processeur de la plupart des tests : celui de ton PC est verrouillé.`} Le chiffre est l’estimation la plus probable, la fourchette ce qu’on peut attendre.
          </p>
          <ul className="gpucmp__games">
            {rows.map((r) => (
              <GameRow key={r.game.id} row={r} names={names} />
            ))}
          </ul>
        </section>

        <details className="more">
          <summary>D’où viennent ces chiffres</summary>
          <p className="note">
            Les images par seconde sont les mêmes estimations que dans « Combien d’images par seconde ? » : une mesure publiée par un testeur reconnu quand la carte a été testée à ce réglage, sinon les cartes testées les plus proches en puissance, chez le même testeur. Quand aucune mesure n’est assez proche, on n’affiche pas de chiffre.
          </p>
          <ul className="sources">
            {rows
              .filter((r) => r.game.anchors.length > 0)
              .map(({ game }) => (
                <li key={game.id}>
                  {game.name} :{' '}
                  {[...new Map([...game.anchors.map((x) => x.source), ...(game.cpuCap?.source ? [game.cpuCap.source] : [])].map((s) => [s.url, s])).values()].map((s, i) => (
                    <span key={s.url}>
                      {i > 0 && ', '}
                      <a href={s.url} target="_blank" rel="noopener noreferrer">
                        {s.name}
                      </a>
                    </span>
                  ))}
                </li>
              ))}
          </ul>
        </details>
      </div>
    </dialog>
  )
}

function priceText(p: CardPrice | undefined): string {
  if (!p) return 'donnée indisponible'
  const where = `${STORE_INFO[p.store].label}, ${p.label}`
  return `${euros(p.price)} (${where}${p.outside ? ', hors de tes magasins' : ''})`
}

function Spec({ label, a, b }: { label: string; a: string; b: string }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{a}</td>
      <td>{b}</td>
    </tr>
  )
}

/** Choisir une carte : on tape pour réduire la liste, puis on choisit dans la liste du téléphone. */
function CardPicker({ side, label, value, onChange }: { side: Side; label: string; value: Gpu; onChange: (g: Gpu) => void }) {
  const id = useId()
  const [query, setQuery] = useState('')
  const found = useMemo(() => findCards(query), [query])
  // La carte choisie reste dans la liste, même quand la recherche l'écarte.
  const list = found.some((g) => g.id === value.id) ? found : [value, ...found]
  return (
    <div className="gpucmp__card" data-side={side}>
      <label htmlFor={`${id}-q`} className="gpucmp__label">
        <span className="gpucmp__swatch" aria-hidden="true" />
        {label}
      </label>
      <input id={`${id}-q`} type="search" className="gpucmp__search" placeholder="Chercher : 5070, RX 9070…" value={query} onChange={(e) => setQuery(e.target.value)} aria-describedby={`${id}-n`} />
      <select aria-label={`${label} : carte choisie`} value={value.id} onChange={(e) => {
        const p = findPart(e.target.value)
        if (p?.kind === 'gpu') onChange(p)
      }}>
        {list.map((g) => (
          <option key={g.id} value={g.id}>
            {g.brand} {g.name}
          </option>
        ))}
      </select>
      <small id={`${id}-n`} className="note" aria-live="polite">
        {query.trim() ? (found.length ? `${found.length} carte${found.length > 1 ? 's' : ''} trouvée${found.length > 1 ? 's' : ''}` : 'Aucune carte trouvée') : ''}
      </small>
    </div>
  )
}

interface Bar {
  side: Side
  label: string
  value: number
  text: string
}

/** Deux barres horizontales, valeurs écrites : lisibles sans la couleur, et par un lecteur d'écran. */
function Bars({ title, items }: { title: string; items: Bar[] }) {
  const max = Math.max(...items.map((i) => i.value), 1)
  const LINE = 34
  return (
    <figure className="gpucmp__chart">
      <figcaption>{title}</figcaption>
      <svg role="img" aria-label={`${title} : ${items.map((i) => `${i.label}, ${i.text}`).join(' ; ')}`} width="100%" height={items.length * LINE}>
        {items.map((it, n) => (
          <g key={it.side} transform={`translate(0 ${n * LINE})`}>
            <text x="0" y="13" className="gpucmp__lbl">
              {it.label}
            </text>
            <text x="100%" y="13" textAnchor="end" className="gpucmp__val">
              {it.text}
            </text>
            <rect x="0" y="18" width="100%" height="10" rx="4" className="gpucmp__track" />
            {it.value > 0 && <rect x="0" y="18" width={`${Math.max(2, (it.value / max) * 100)}%`} height="10" rx="4" className="gpucmp__bar" data-side={it.side} />}
          </g>
        ))}
      </svg>
    </figure>
  )
}

const fpsText = (e: Estimate) => `${e.fps} images/s (${e.low} à ${e.high})`

/** Un jeu : deux barres sur la même échelle, ou pourquoi il n'y a pas de chiffre. */
function GameRow({ row, names }: { row: FpsRow; names: Record<Side, string> }) {
  const { game } = row
  if (!row.a && !row.b) {
    return (
      <li className="gpucmp__game">
        <h4>{game.name}</h4>
        <p className="note">{game.noData ? `Pas de données fiables. ${game.noData}` : 'Pas de données fiables pour ces deux cartes à ce réglage.'}</p>
      </li>
    )
  }
  const limits = (['a', 'b'] as Side[]).flatMap((s) => {
    const e = row[s]
    return e && e.limit !== 'carte' ? [`${names[s]} : ${SHORT_LIMITS[e.limit]}${e.estimatedCap ? ' (ordre de grandeur)' : ''}`] : []
  })
  return (
    <li className="gpucmp__game">
      <Bars
        title={game.name}
        items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: row[s]?.fps ?? 0, text: row[s] ? fpsText(row[s]!) : 'pas de mesure proche' }))}
      />
      {limits.length > 0 && <p className="note">{limits.join(' ; ')}.</p>}
    </li>
  )
}
