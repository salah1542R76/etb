import { estimate, verdict, type Estimate } from '../core/fps'
import { GAMES, findGame, type Game, type Quality } from '../core/games'
import type { Gpu, Resolution } from '../core/model'
import { findPart } from '../core/parts'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { SimPreview } from '../scene/simhost'
import { Choice } from './controls'
import { Rail } from './rail'
import { num, t as tr, type Key } from '../i18n'
import { useT } from '../i18n/react'

const QUALITY_LABELS: Record<Quality, Key> = { bas: 'quality.label.bas', moyen: 'quality.label.moyen', eleve: 'quality.label.eleve', ultra: 'quality.label.ultra' }
const RES_LABELS: Record<Resolution, string> = { '1080p': '1080p', '1440p': '1440p', '4k': '4K' }
const LIMITS = { carte: 'fpsp.limitCard', processeur: 'fpsp.limitCpu', plafond: 'fpsp.limitCap' } as const
const SHORT_LIMITS = { processeur: 'fpsp.shortCpu', plafond: 'fpsp.shortCap' } as const

/** Pourquoi une ligne n'a pas de chiffre, en quelques mots ; le détail est dans « D'où viennent ces chiffres ». */
const why = (g: Game) => tr(!g.pc ? 'fpsp.notPc' : g.noData || !g.anchors.length ? 'fpsp.noComparable' : 'fpsp.noClose')

/** La carte de la mesure de référence, telle que testée. */
const testedCard = (e: Estimate) => {
  const p = findPart(e.anchor.gpu)
  return e.anchor.proxy ?? (p?.kind === 'gpu' ? `${p.chip} ${tr('unit.gb', { n: p.vram })}` : e.anchor.gpu)
}

/** La mesure de référence a été faite sur la même puce, avec la même mémoire, que la carte de ce PC. */
const ownCard = (e: Estimate, gpu: Gpu) => {
  const p = findPart(e.anchor.gpu)
  return !e.anchor.proxy && p?.kind === 'gpu' && p.chip === gpu.chip && p.vram === gpu.vram
}

/** Images par seconde attendues pour ce PC, jeu par jeu, avec une mini-simulation sur l'écran. */
export function FpsPanel() {
  const parts = useWorkspace((s) => s.build.parts)
  const wanted = useWorkspace((s) => s.prefs.resolution)
  const hasScreen = useWorkspace((s) => s.gear.lines.some((l) => l.category === 'ecran'))
  const look = useWorkspace((s) => s.look)
  const game = usePlay((s) => s.game)
  const quality = usePlay((s) => s.quality)
  const chosenRes = usePlay((s) => s.res)
  const pick = usePlay((s) => s.pick)
  const setQuality = usePlay((s) => s.setQuality)
  const setRes = usePlay((s) => s.setRes)
  const res: Resolution = chosenRes ?? wanted
  const t = useT()

  if (parts.gpu.vendor === 'integre') {
    return (
      <section className="fps">
        <h2>{t('fpsp.title')}</h2>
        <p className="note">{t('fpsp.noGpu')}</p>
      </section>
    )
  }

  const shown = GAMES.filter((g) => g.inFpsList).map((g) => ({ g, e: estimate(g, parts, res, quality) }))
  const selected = game ? shown.find((r) => r.g.id === game) : undefined
  const current = selected?.e
  const sel = selected?.g ?? (game ? findGame(game) : undefined)

  const choose = (g: Game, e: Estimate | undefined) => {
    // Pas de chiffre, pas de simulation : la ligne ne fait rien.
    if (!e) return
    if (game === g.id) {
      pick(null)
      look('pc')
    } else {
      pick(g.id)
      look('ecran')
    }
  }

  return (
    <section className="fps" aria-label={t('fpsp.label')}>
      <h2>{t('fpsp.title')}</h2>
      <p className="note">{t('fpsp.lead')}</p>
      <Choice<Resolution>
        label={t('fpsp.res')}
        value={res}
        onChange={setRes}
        options={[{ value: '1080p', label: '1080p' }, { value: '1440p', label: '1440p' }, { value: '4k', label: '4K' }]}
      />
      <Choice<Quality> label={t('fpsp.quality')} value={quality} onChange={setQuality} options={(Object.keys(QUALITY_LABELS) as Quality[]).map((q) => ({ value: q, label: t(QUALITY_LABELS[q]) }))} />

      <Rail className="fpslist rail__track--stack">
        {shown.map(({ g, e }) => {
          const v = e && verdict(e.fps)
          return (
            <li key={g.id}>
              <button type="button" className="fpsrow" aria-pressed={game === g.id} data-tone={v?.tone} data-sound="select" aria-disabled={!e} onClick={() => choose(g, e)}>
                <span className="fpsrow__name">
                  {g.name}
                  <br />
                  {/* La fourchette et la limite sous le nom : à droite, un mot court pour laisser la place au nom sur téléphone. */}
                  <small className="note">{e ? `${t('fpsp.range', { low: e.low, high: e.high })}${e.limit !== 'carte' ? `, ${t(SHORT_LIMITS[e.limit])}` : ''}` : why(g)}</small>
                </span>
                {e ? (
                  <>
                    <span className="fpsrow__fps">
                      {e.fps}
                      <small> {t('fpsp.unit')}</small>
                    </span>
                    <span className="fpsrow__verdict">{v!.label}</span>
                  </>
                ) : null}
              </button>
            </li>
          )
        })}
      </Rail>

      {sel && current && (
        <div className="fpscard">
          <SimPreview label={t('fpsp.sim', { game: sel.name, fps: current.fps })} />
          <p className="note">
            {t('fpsp.drawn', { fps: current.fps })}
            {!hasScreen && t('fpsp.addScreen')}
          </p>
          <p>
            <strong>{t('fpsp.fps', { fps: current.fps })}</strong>
            {t('fpsp.between', { low: current.low, high: current.high })}{' '}
            {current.basis === 'proche'
              ? t('fpsp.exact')
              : ownCard(current, parts.gpu) && current.anchor.res === res && current.anchor.quality === quality
                ? t(current.limit === 'plafond' ? 'fpsp.ownCapped' : 'fpsp.ownCpu', { measured: num(current.anchor.fps), fps: current.fps })
                : ownCard(current, parts.gpu)
                  ? t('fpsp.ownOther')
                  : t('fpsp.nearest')}
          </p>
          <p className="note">
            {t('fpsp.reference', { card: testedCard(current), res: RES_LABELS[current.anchor.res], quality: t(QUALITY_LABELS[current.anchor.quality]), fps: num(current.anchor.fps) })}
            {current.upscaled && t('fpsp.upscaled')}
            {sel.rtUltra && current.anchor.quality === 'ultra' && t('fpsp.rt')} ({current.anchor.source.name}).
            {current.anchor.proxy && t('fpsp.proxy')}
          </p>
          <p className="note">
            {t(LIMITS[current.limit])}
            {current.estimatedCap && t('fpsp.roughCap')} {sel.load}
          </p>
          {sel.caveat && <p className="note">{t('fpsp.caveat', { text: sel.caveat })}</p>}
        </div>
      )}

      <details className="more">
        <summary>{t('fpsp.sources')}</summary>
        <p className="note">{t('fpsp.method')}</p>
        {shown.some(({ g }) => g.noData) && (
          <ul className="sources">
            {shown
              .filter(({ g }) => g.noData)
              .map(({ g }) => (
                <li key={g.id}>
                  {t('fpsp.gameNote', { game: g.name, text: g.noData! })}
                </li>
              ))}
          </ul>
        )}
        <ul className="sources">
          {shown
            .filter(({ g }) => g.anchors.length > 0)
            .map(({ g }) => (
              <li key={g.id}>
                {t('fpsp.gameSources', { game: g.name })}{' '}
                {[...new Map([...g.anchors.map((a) => a.source), ...(g.cpuCap?.source ? [g.cpuCap.source] : [])].map((s) => [s.url, s])).values()].map((s, i) => (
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
    </section>
  )
}
