import { gearOf } from '../core/gear'
import { PANEL_LABEL, hzStep, screenMisses } from '../core/gearpicker'
import { HZ_STEPS, PANELS, RATIOS, type Panel, type Ratio, type Resolution, type ScreenWish } from '../core/model'
import { fitText, gamesFor, screenFit } from '../core/refresh'
import { MS_STEPS } from '../core/share'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { Button, Choice } from './controls'
import { num, t as tr } from '../i18n'
import { useT } from '../i18n/react'

const RES_LABEL: Record<Resolution, string> = { '1080p': '1080p', '1440p': '1440p', '4k': '4K' }
const ratioLabel = (r: Ratio) => (r === '16:9' ? r : tr(r === '21:9' ? 'screen.ratio219' : 'screen.ratio329'))
const SCREEN_FILTERS = ['hz', 'ms', 'panel', 'ratio', 'inches', 'priceMin', 'priceMax'] as const

/** Réglages précis de l'écran : Établi choisit dans ce qui les respecte, ou le plus proche si rien ne les coche tous. */
export function ScreenFilters() {
  const screen = useWorkspace((s) => s.prefs.screen ?? {})
  const resolution = useWorkspace((s) => s.prefs.resolution)
  const setPrefs = useWorkspace((s) => s.setPrefs)
  const set =
    <K extends keyof ScreenWish>(key: K) =>
    (value: ScreenWish[K] | 0 | '') =>
      setPrefs({ screen: { ...screen, [key]: value || undefined } })
  const count = SCREEN_FILTERS.filter((k) => screen[k]).length
  const t = useT()
  const ANY = { value: 0, label: t('common.any') }

  return (
    <details className="group more screenset">
      <summary>
        {t('screen.title')}
        {count ? ` ${t('screen.filters', { n: count })}` : ''}
      </summary>
      <Choice<Resolution>
        label={t('screen.res')}
        value={resolution}
        onChange={(r) => setPrefs({ resolution: r })}
        options={(['1080p', '1440p', '4k'] as const).map((r) => ({ value: r, label: RES_LABEL[r] }))}
      />
      <p className="note">{t('screen.resNote')}</p>
      <Choice<number> label={t('screen.hz')} value={screen.hz ?? 0} onChange={set('hz')} options={[ANY, ...HZ_STEPS.map((hz) => ({ value: hz, label: hz === 360 ? t('screen.hzMax') : `${hz} Hz` }))]} />
      {screen.hz && !gearOf('ecran').some((g) => g.shape.hz !== undefined && hzStep(g.shape.hz) === screen.hz) ? (
        <p className="note">{t('screen.noHz', { hz: screen.hz })}</p>
      ) : null}
      <Choice<number> label={t('screen.ms')} value={screen.ms ?? 0} onChange={set('ms')} options={[ANY, ...MS_STEPS.map((ms) => ({ value: ms, label: t('screen.msMax', { ms: num(ms) }) }))]} />
      <Choice<Panel | ''> label={t('screen.panel')} value={screen.panel ?? ''} onChange={set('panel')} options={[{ value: '', label: t('common.any') }, ...PANELS.map((p) => ({ value: p, label: PANEL_LABEL[p] }))]} />
      <Choice<Ratio | ''> label={t('screen.ratio')} value={screen.ratio ?? ''} onChange={set('ratio')} options={[{ value: '', label: t('common.any') }, ...RATIOS.map((r) => ({ value: r, label: ratioLabel(r) }))]} />
      <Choice<number> label={t('screen.size')} value={screen.inches ?? 0} onChange={set('inches')} options={[ANY, ...[24, 27, 32, 34, 49].map((n) => ({ value: n, label: t('unit.inches', { n }) }))]} />
      <Choice<number> label={t('screen.priceMin')} value={screen.priceMin ?? 0} onChange={set('priceMin')} options={[ANY, ...[150, 300, 500].map((n) => ({ value: n, label: t('unit.eur', { n }) }))]} />
      <Choice<number> label={t('screen.priceMax')} value={screen.priceMax ?? 0} onChange={set('priceMax')} options={[ANY, ...[150, 250, 400, 700, 1000].map((n) => ({ value: n, label: t('unit.eur', { n }) }))]} />
      <p className="note">{t('screen.msNote')}</p>
      {count > 0 && (
        <Button kind="quiet" onClick={() => setPrefs({ screen: Object.fromEntries(Object.entries(screen).filter(([k]) => !(SCREEN_FILTERS as readonly string[]).includes(k))) })}>
          {t('screen.clear')}
        </Button>
      )}
    </details>
  )
}

/** L'écran choisi face au PC : ce que le PC rend dans tes jeux, comparé à la fréquence de l'écran. */
export function ScreenFit() {
  const line = useWorkspace((s) => s.gear.lines.find((l) => l.category === 'ecran'))
  const parts = useWorkspace((s) => s.build.parts)
  const prefs = useWorkspace((s) => s.prefs)
  const imposed = useWorkspace((s) => !!s.gearCustom.ecran)
  const picked = usePlay((s) => s.game)
  const installed = usePlay((s) => s.installed)
  const t = useT()
  if (!line) return null
  const { hz, panel, ms, res } = line.item.shape
  const spec = [panel && (panel === 'oled' ? 'OLED' : PANEL_LABEL[panel]), hz && `${hz} Hz`, ms !== undefined && t('screen.gtg', { ms: num(ms) })].filter(Boolean).join(', ')
  const misses = imposed ? [] : screenMisses(line.item, line.price, prefs.screen)
  const games = prefs.usage === 'jeux' || prefs.usage === 'esport' || prefs.usage === 'stream'

  return (
    <section className="group screenfit" aria-labelledby="screenfit-title">
      <h2 id="screenfit-title">{t('screenfit.title')}</h2>
      <p>{t('screenfit.spec', { name: `${line.item.brand} ${line.item.name}`, spec: spec || t('screenfit.incomplete') })}</p>
      {misses.length > 0 && <p className="note">{t('screenfit.misses', { misses: misses.join(', ') })}</p>}
      {!hz ? (
        <p className="note">{t('screenfit.noHz')}</p>
      ) : !games ? null : parts.gpu.vendor === 'integre' ? (
        <p className="note">{t('screenfit.noGpu')}</p>
      ) : (
        <ul className="screenfit__list">
          {screenFit(parts, hz, res ?? prefs.resolution, gamesFor(prefs.usage, [picked, ...installed])).map((f) => {
            const { line: text, verdict } = fitText(f)
            return (
              <li key={f.game.id} data-uses={f.uses}>
                <span>{text}</span>
                <small>{verdict}</small>
              </li>
            )
          })}
        </ul>
      )}
      {hz && games && <p className="note">{t('screenfit.note')}</p>}
    </section>
  )
}
