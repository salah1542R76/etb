import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Estimate } from '../core/fps'
import type { Quality } from '../core/games'
import { cardPrice, compareCpu, compareCpuFps, compareFps, comparePcFps, cpus, cpuTestGpu, findCards, findCpus, preselect, preselectCpu, presetPc, value, type CardPrice, type FpsRow } from '../core/gpucompare'
import { PRICE_DATE, type Cpu, type Gpu, type Resolution } from '../core/model'
import { PRESETS } from '../core/presets'
import { euros } from '../core/money'
import { findPart } from '../core/parts'
import { STORE_INFO } from '../core/stores'
import { useReveal } from '../state/access'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { Button, Choice } from './controls'
import { locale, t as tr, type Key } from '../i18n'
import { useT } from '../i18n/react'

const QUALITY_LABELS: Record<Quality, Key> = { bas: 'quality.label.bas', moyen: 'quality.label.moyen', eleve: 'quality.label.eleve', ultra: 'quality.label.ultra' }
const RES_LABELS: Record<Resolution, string> = { '1080p': '1080p', '1440p': '1440p', '4k': '4K' }
const SHORT_LIMITS = { processeur: 'fpsp.shortCpu', plafond: 'fpsp.shortCap' } as const
const one = { format: (n: number) => n.toLocaleString(locale(), { maximumFractionDigits: 1, minimumFractionDigits: 1 }) }
const euro1 = { format: (n: number) => n.toLocaleString(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 2, minimumFractionDigits: 2 }) }
const PRICE_LABEL = { neuf: 'gpu.label.neuf', occasion: 'gpu.label.occasion', estimation: 'gpu.label.estimation' } as const

type Side = 'a' | 'b'

/** Le bouton du PC qui ouvre le comparateur. Le panneau n'est monté qu'ouvert : rien à calculer sinon. */
export function GpuCompareButton() {
  const [open, setOpen] = useState(false)
  const t = useT()
  return (
    <div className="gpucmp-open">
      <Button onClick={() => setOpen(true)}>{t('cmp.open')}</Button>
      {open && <Compare onClose={() => setOpen(false)} />}
    </div>
  )
}

/** Nom court pour les graphiques : la puce et sa mémoire ; la marque s'ajoute si les deux cartes ont la même puce. */
const short = (g: Gpu, other: Gpu) => (g.chip === other.chip && g.vram === other.vram && g.id !== other.id ? `${g.brand} ${g.chip}` : `${g.chip} ${tr('unit.gb', { n: g.vram })}`)

type Tab = 'gpu' | 'cpu' | 'pc'

/** La fenêtre et ses trois onglets. */
function Compare({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [tab, setTab] = useState<Tab>('gpu')
  const [seen, setSeen] = useState<Tab[]>(['gpu'])
  const open = (next: Tab) => {
    setTab(next)
    setSeen((s) => (s.includes(next) ? s : [...s, next]))
  }
  const t = useT()

  useEffect(() => {
    const d = box.current
    if (d && !d.open) d.showModal()
  }, [])

  return (
    <dialog ref={box} className="gpucmp" aria-labelledby={titleId} onClose={onClose} onClick={(e) => e.target === e.currentTarget && box.current?.close()}>
      <div className="gpucmp__in">
        <header className="gpucmp__head">
          <h2 id={titleId}>{t('cmp.title')}</h2>
          <button type="button" className="gpucmp__close" onClick={() => box.current?.close()}>
            {t('common.close')}
          </button>
        </header>
        <Choice<Tab> label={t('cmp.what')} value={tab} onChange={open} options={[{ value: 'gpu', label: t('cmp.gpu') }, { value: 'cpu', label: t('cmp.cpu') }, { value: 'pc', label: t('cmp.pc') }]} />
        {/* Un onglet visité reste monté, caché : y revenir retrouve les pièces et réglages choisis. */}
        {(['gpu', 'cpu', 'pc'] as Tab[]).map((x) =>
          seen.includes(x) ? (
            <div key={x} className="gpucmp__tab" hidden={tab !== x}>
              {x === 'gpu' ? <GpuBody /> : x === 'cpu' ? <CpuBody /> : <PcBody />}
            </div>
          ) : null,
        )}
      </div>
    </dialog>
  )
}

function GpuBody() {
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
  const t = useT()

  const rows = useMemo(() => compareFps(parts, cpu, a, b, res, quality), [parts, cpu, a, b, res, quality])
  const price = { a: cardPrice(a, stores), b: cardPrice(b, stores) }
  const worth = { a: value(rows, 'a', price.a?.price), b: value(rows, 'b', price.b?.price) }
  const names = { a: short(a, b), b: short(b, a) }

  return (
    <>
        <p className="note">{t('gpu.lead')}</p>

        <div className="gpucmp__pick">
          <PartPicker side="a" label={t('gpu.first')} placeholder={t('gpu.search')} value={a} find={findCards} onChange={setA} />
          <PartPicker side="b" label={t('gpu.second')} placeholder={t('gpu.search')} value={b} find={findCards} onChange={setB} />
        </div>

        <table className="gpucmp__specs">
          <caption className="visually-hidden">{t('gpu.specs')}</caption>
          <thead>
            <tr>
              <td />
              <th scope="col" data-side="a">{names.a}</th>
              <th scope="col" data-side="b">{names.b}</th>
            </tr>
          </thead>
          <tbody>
            <Spec label={t('gpu.fullName')} a={`${a.brand} ${a.name}`} b={`${b.brand} ${b.name}`} />
            <Spec label={t('gpu.generation')} a={a.arch ?? t('common.unavailable')} b={b.arch ?? t('common.unavailable')} />
            <Spec label={t('gpu.memory')} a={t('unit.gb', { n: a.vram })} b={t('unit.gb', { n: b.vram })} />
            <Spec label={t('gpu.power')} a={`${a.watts} W`} b={`${b.watts} W`} />
            <Spec label={t('gpu.price')} a={priceText(price.a)} b={priceText(price.b)} />
          </tbody>
        </table>
        <p className="note">{t('gpu.specNote', { date: PRICE_DATE })}</p>

        <Choice<Resolution> label={t('fpsp.res')} value={res} onChange={setRes} options={(['1080p', '1440p', '4k'] as Resolution[]).map((r) => ({ value: r, label: RES_LABELS[r] }))} />
        <Choice<Quality> label={t('fpsp.quality')} value={quality} onChange={setQuality} options={(Object.keys(QUALITY_LABELS) as Quality[]).map((q) => ({ value: q, label: t(QUALITY_LABELS[q]) }))} />

        <section className="gpucmp__block" aria-labelledby={`${titleId}-value`}>
          <h3 id={`${titleId}-value`}>{t('gpu.value')}</h3>
          {worth.a && worth.b ? (
            <>
              <p className="note">{t('gpu.avg', { n: worth.a.games, res: RES_LABELS[res], quality: t(QUALITY_LABELS[quality]) })}</p>
              <Bars
                title={t('gpu.avgFps')}
                items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: worth[s]!.fps, text: t('unit.fps', { n: Math.round(worth[s]!.fps) }) }))}
              />
              <Bars
                title={t('gpu.perFps')}
                items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: worth[s]!.perFps ?? 0, text: worth[s]!.perFps ? euro1.format(worth[s]!.perFps!) : t('gpu.noPrice') }))}
              />
              <Bars
                title={t('gpu.per100')}
                items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: worth[s]!.per100 ?? 0, text: worth[s]!.per100 ? t('unit.fps', { n: one.format(worth[s]!.per100!) }) : t('gpu.noPrice') }))}
              />
            </>
          ) : (
            <p className="note">{t('gpu.notEnough')}</p>
          )}
          <Bars
            title={t('gpu.price')}
            items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: price[s]?.price ?? 0, text: price[s] ? euros(price[s]!.price) : t('common.unavailable') }))}
          />
          <Bars title={t('gpu.powerLess')} items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: (s === 'a' ? a : b).watts, text: `${(s === 'a' ? a : b).watts} W` }))} />
        </section>

        <section className="gpucmp__block" aria-labelledby={`${titleId}-fps`}>
          <h3 id={`${titleId}-fps`}>
            {t('gpu.fpsTitle', { res: RES_LABELS[res], quality: t(QUALITY_LABELS[quality]) })}
          </h3>
          <p className="note">
            {own ? t('gpu.ownCpu', { cpu: cpu.name }) : t('gpu.testCpu', { cpu: cpu.name })}
            {t('gpu.figure')}
          </p>
          <ul className="gpucmp__games">
            {rows.map((r) => (
              <GameRow key={r.game.id} row={r} names={names} />
            ))}
          </ul>
        </section>

        <details className="more">
          <summary>{t('fpsp.sources')}</summary>
          <p className="note">{t('gpu.method')}</p>
          <ul className="sources">
            {rows
              .filter((r) => r.game.anchors.length > 0)
              .map(({ game }) => (
                <li key={game.id}>
                  {t('fpsp.gameSources', { game: game.name })}{' '}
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
    </>
  )
}

/** Résolution et réglages. */
function ResQuality({ res, setRes, quality, setQuality }: { res: Resolution; setRes: (r: Resolution) => void; quality: Quality; setQuality: (q: Quality) => void }) {
  const t = useT()
  return (
    <>
      <Choice<Resolution> label={t('fpsp.res')} value={res} onChange={setRes} options={(['1080p', '1440p', '4k'] as Resolution[]).map((r) => ({ value: r, label: RES_LABELS[r] }))} />
      <Choice<Quality> label={t('fpsp.quality')} value={quality} onChange={setQuality} options={(Object.keys(QUALITY_LABELS) as Quality[]).map((q) => ({ value: q, label: t(QUALITY_LABELS[q]) }))} />
    </>
  )
}

/** Les deux barres d'un graphique, une par côté. */
const pair = (names: Record<Side, string>, values: Record<Side, number>, text: (s: Side) => string): Bar[] =>
  (['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: values[s], text: text(s) }))

function SpecHead({ names }: { names: Record<Side, string> }) {
  const t = useT()
  return (
    <>
      <caption className="visually-hidden">{t('gpu.specs')}</caption>
      <thead>
        <tr>
          <td />
          <th scope="col" data-side="a">{names.a}</th>
          <th scope="col" data-side="b">{names.b}</th>
        </tr>
      </thead>
    </>
  )
}

function CpuBody() {
  const parts = useWorkspace((s) => s.build.parts)
  const stores = useWorkspace((s) => s.prefs.stores)
  const wanted = useWorkspace((s) => s.prefs.resolution)
  const playQuality = usePlay((s) => s.quality)
  const { sees } = useReveal()
  // Le processeur du PC n'est proposé que s'il est visible.
  const [first] = useState(() => preselectCpu(sees('cpu') ? parts.cpu : cpus()[0]!))
  const [a, setA] = useState<Cpu>(first[0])
  const [b, setB] = useState<Cpu>(first[1])
  const [res, setRes] = useState<Resolution>(wanted)
  const [quality, setQuality] = useState<Quality>(playQuality)
  const gpu = cpuTestGpu(parts.gpu)
  const { rows, counted } = useMemo(() => compareCpuFps(parts, gpu, a, b, res, quality), [parts, gpu, a, b, res, quality])
  const price = { a: cardPrice(a, stores), b: cardPrice(b, stores) }
  const names = { a: a.name, b: b.name }
  const t = useT()
  const yes = (on: boolean) => (on ? t('common.yes') : t('common.no'))

  return (
    <>
      <p className="note">{t('cpu.lead')}</p>
      <div className="gpucmp__pick">
        <PartPicker side="a" label={t('cpu.first')} placeholder={t('cpu.search')} value={a} find={findCpus} onChange={setA} />
        <PartPicker side="b" label={t('cpu.second')} placeholder={t('cpu.search')} value={b} find={findCpus} onChange={setB} />
      </div>
      <table className="gpucmp__specs">
        <SpecHead names={names} />
        <tbody>
          <Spec label={t('cpu.cores')} a={String(a.cores)} b={String(b.cores)} />
          <Spec label={t('cpu.socket')} a={a.socket} b={b.socket} />
          <Spec label={t('gpu.power')} a={`${a.watts} W`} b={`${b.watts} W`} />
          <Spec label={t('cpu.igpu')} a={yes(a.igpu)} b={yes(b.igpu)} />
          <Spec label={t('cpu.cooler')} a={yes(a.boxedCooler)} b={yes(b.boxedCooler)} />
          <Spec label={t('gpu.price')} a={priceText(price.a)} b={priceText(price.b)} />
        </tbody>
      </table>
      <p className="note">{t('gpu.specNote', { date: PRICE_DATE })}</p>

      <section className="gpucmp__block">
        <Bars title={t('cpu.gameIndex')} items={pair(names, { a: a.game, b: b.game }, (s) => String(s === 'a' ? a.game : b.game))} />
        <Bars title={t('cpu.workIndex')} items={pair(names, { a: a.work, b: b.work }, (s) => String(s === 'a' ? a.work : b.work))} />
        <p className="note">{t('cpu.indexNote')}</p>
        <Bars title={t('gpu.price')} items={pair(names, { a: price.a?.price ?? 0, b: price.b?.price ?? 0 }, (s) => (price[s] ? euros(price[s]!.price) : t('common.unavailable')))} />
        <Bars title={t('gpu.powerLess')} items={pair(names, { a: a.watts, b: b.watts }, (s) => `${(s === 'a' ? a : b).watts} W`)} />
      </section>

      <ResQuality res={res} setRes={setRes} quality={quality} setQuality={setQuality} />
      <section className="gpucmp__block">
        <h3>{t('cpu.fpsTitle', { gpu: gpu.chip })}</h3>
        {rows.length ? (
          <>
            <p className="note">{t('cpu.changed', { n: rows.length, total: counted })}</p>
            <ul className="gpucmp__games">
              {rows.map((r) => (
                <GameRow key={r.game.id} row={r} names={names} />
              ))}
            </ul>
          </>
        ) : (
          <p className="note">{t('cpu.same', { total: counted })}</p>
        )}
      </section>
    </>
  )
}

/**
 * Deux PC entiers. On ne montre que ce que l'aperçu montre gratuitement : processeur, carte graphique, total et images
 * par seconde. Le reste des pièces se débloque : il n'apparaît pas ici.
 */
function PcBody() {
  const build = useWorkspace((s) => s.build)
  const owned = useWorkspace((s) => s.prefs.owned)
  const wanted = useWorkspace((s) => s.prefs.resolution)
  const playQuality = usePlay((s) => s.quality)
  const { sees } = useReveal()
  const [chosen, setChosen] = useState<Record<Side, string>>({ a: 'mine', b: 'qhd' })
  const [res, setRes] = useState<Resolution>(wanted)
  const [quality, setQuality] = useState<Quality>(playQuality)
  const t = useT()
  const choices = [{ id: 'mine', label: t('pcc.mine') }, ...PRESETS.map((p) => ({ id: p.id, label: p.label }))]
  const pcs = useMemo(() => {
    const pick = (id: string) => {
      const preset = PRESETS.find((p) => p.id === id)
      return preset ? presetPc(preset, owned) : build
    }
    return { a: pick(chosen.a), b: pick(chosen.b) }
  }, [chosen, build, owned])
  const nameOf = (id: string) => choices.find((x) => x.id === id)!.label
  const names = { a: nameOf(chosen.a), b: nameOf(chosen.b) }
  const rows = useMemo(() => comparePcFps(pcs.a.parts, pcs.b.parts, res, quality), [pcs, res, quality])
  const worth = { a: value(rows, 'a', pcs.a.total), b: value(rows, 'b', pcs.b.total) }
  const shown = (side: Side, kind: 'cpu' | 'gpu') => {
    const p = pcs[side].parts[kind]
    return chosen[side] !== 'mine' || sees(kind) ? `${p.brand} ${p.name}` : t('pcc.hidden')
  }

  return (
    <>
      <p className="note">{t('pcc.lead')}</p>
      <div className="gpucmp__pick">
        {(['a', 'b'] as Side[]).map((side) => (
          <div key={side} className="gpucmp__card" data-side={side}>
            <label className="gpucmp__label">
              <span className="gpucmp__swatch" aria-hidden="true" />
              {t(side === 'a' ? 'pcc.first' : 'pcc.second')}
              <select value={chosen[side]} onChange={(e) => setChosen({ ...chosen, [side]: e.target.value })}>
                {choices.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ))}
      </div>
      <table className="gpucmp__specs">
        <SpecHead names={names} />
        <tbody>
          <Spec label={t('pcc.total')} a={euros(pcs.a.total)} b={euros(pcs.b.total)} />
          <Spec label={t('pcc.cpu')} a={shown('a', 'cpu')} b={shown('b', 'cpu')} />
          <Spec label={t('pcc.gpu')} a={shown('a', 'gpu')} b={shown('b', 'gpu')} />
        </tbody>
      </table>

      <ResQuality res={res} setRes={setRes} quality={quality} setQuality={setQuality} />
      <section className="gpucmp__block">
        <Bars title={t('pcc.total')} items={pair(names, { a: pcs.a.total, b: pcs.b.total }, (s) => euros(pcs[s].total))} />
        {worth.a && worth.b ? (
          <>
            <p className="note">{t('gpu.avg', { n: worth.a.games, res: RES_LABELS[res], quality: t(QUALITY_LABELS[quality]) })}</p>
            <Bars title={t('gpu.avgFps')} items={pair(names, { a: worth.a.fps, b: worth.b.fps }, (s) => t('unit.fps', { n: Math.round(worth[s]!.fps) }))} />
            <Bars title={t('gpu.perFps')} items={pair(names, { a: worth.a.perFps ?? 0, b: worth.b.perFps ?? 0 }, (s) => (worth[s]!.perFps ? euro1.format(worth[s]!.perFps!) : t('gpu.noPrice')))} />
          </>
        ) : (
          <p className="note">{t('gpu.notEnough')}</p>
        )}
      </section>
      <section className="gpucmp__block">
        <h3>{t('gpu.fpsTitle', { res: RES_LABELS[res], quality: t(QUALITY_LABELS[quality]) })}</h3>
        <ul className="gpucmp__games">
          {rows.map((r) => (
            <GameRow key={r.game.id} row={r} names={names} />
          ))}
        </ul>
      </section>
    </>
  )
}

function priceText(p: CardPrice | undefined): string {
  if (!p) return tr('common.unavailable')
  const where = `${STORE_INFO[p.store].label}, ${tr(PRICE_LABEL[p.label])}`
  return `${euros(p.price)} (${where}${p.outside ? tr('gpu.outside') : ''})`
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

/** Choisir une pièce : on tape pour réduire la liste, puis on choisit dans la liste du téléphone. */
function PartPicker<T extends Gpu | Cpu>({ side, label, placeholder, value, find, onChange }: { side: Side; label: string; placeholder: string; value: T; find: (query: string) => T[]; onChange: (p: T) => void }) {
  const id = useId()
  const [query, setQuery] = useState('')
  const found = useMemo(() => find(query), [find, query])
  // La carte choisie reste dans la liste, même quand la recherche l'écarte.
  const list = found.some((g) => g.id === value.id) ? found : [value, ...found]
  const t = useT()
  return (
    <div className="gpucmp__card" data-side={side}>
      <label htmlFor={`${id}-q`} className="gpucmp__label">
        <span className="gpucmp__swatch" aria-hidden="true" />
        {label}
      </label>
      <input id={`${id}-q`} type="search" className="gpucmp__search" placeholder={placeholder} value={query} onChange={(e) => setQuery(e.target.value)} aria-describedby={`${id}-n`} />
      <select aria-label={t('gpu.chosen', { label })} value={value.id} onChange={(e) => {
        const p = findPart(e.target.value)
        if (p?.kind === value.kind) onChange(p as T)
      }}>
        {list.map((g) => (
          <option key={g.id} value={g.id}>
            {g.brand} {g.name}
          </option>
        ))}
      </select>
      <small id={`${id}-n`} className="note" aria-live="polite">
        {query.trim() ? (found.length ? t('gpu.found', { n: found.length }) : t('gpu.noneFound')) : ''}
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
      <svg role="img" aria-label={tr('gpu.chartLabel', { title, items: items.map((i) => `${i.label}, ${i.text}`).join(' ; ') })} width="100%" height={items.length * LINE}>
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

const fpsText = (e: Estimate) => tr('gpu.fpsText', { fps: e.fps, low: e.low, high: e.high })

/** Un jeu : deux barres sur la même échelle, ou pourquoi il n'y a pas de chiffre. */
function GameRow({ row, names }: { row: FpsRow; names: Record<Side, string> }) {
  const { game } = row
  const t = useT()
  if (!row.a && !row.b) {
    return (
      <li className="gpucmp__game">
        <h4>{game.name}</h4>
        <p className="note">{game.noData ? t('gpu.noDataGame', { text: game.noData }) : t('gpu.noData')}</p>
      </li>
    )
  }
  const limits = (['a', 'b'] as Side[]).flatMap((s) => {
    const e = row[s]
    return e && e.limit !== 'carte' ? [`${t('gpu.limit', { name: names[s], limit: t(SHORT_LIMITS[e.limit]) })}${e.estimatedCap ? t('gpu.rough') : ''}`] : []
  })
  return (
    <li className="gpucmp__game">
      <Bars
        title={game.name}
        items={(['a', 'b'] as Side[]).map((s) => ({ side: s, label: names[s], value: row[s]?.fps ?? 0, text: row[s] ? fpsText(row[s]!) : t('gpu.noClose') }))}
      />
      {limits.length > 0 && <p className="note">{limits.join(' ; ')}.</p>}
    </li>
  )
}
