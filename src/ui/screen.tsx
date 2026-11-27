import { gearOf } from '../core/gear'
import { PANEL_LABEL, hzStep, screenMisses } from '../core/gearpicker'
import { HZ_STEPS, PANELS, RATIOS, type Panel, type Ratio, type Resolution, type ScreenWish } from '../core/model'
import { fitText, gamesFor, screenFit } from '../core/refresh'
import { MS_STEPS } from '../core/share'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { Button, Choice } from './controls'

const RES_LABEL: Record<Resolution, string> = { '1080p': '1080p', '1440p': '1440p', '4k': '4K' }
const RATIO_LABEL: Record<Ratio, string> = { '16:9': '16:9', '21:9': '21:9, très large', '32:9': '32:9, deux écrans en un' }
const ANY = { value: 0, label: 'Peu importe' } as const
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

  return (
    <details className="group more screenset">
      <summary>Régler l’écran{count ? ` (${count} filtre${count > 1 ? 's' : ''})` : ''}</summary>
      <Choice<Resolution>
        label="Définition"
        value={resolution}
        onChange={(r) => setPrefs({ resolution: r })}
        options={(['1080p', '1440p', '4k'] as const).map((r) => ({ value: r, label: RES_LABEL[r] }))}
      />
      <p className="note">La définition règle aussi le PC conseillé : il est choisi pour jouer à cette netteté.</p>
      <Choice<number> label="Fréquence (images par seconde affichées)" value={screen.hz ?? 0} onChange={set('hz')} options={[ANY, ...HZ_STEPS.map((hz) => ({ value: hz, label: hz === 360 ? '360 Hz et +' : `${hz} Hz` }))]} />
      {screen.hz && !gearOf('ecran').some((g) => g.shape.hz !== undefined && hzStep(g.shape.hz) === screen.hz) ? (
        <p className="note">Aucun écran à {screen.hz} Hz dans le catalogue : Établi prend le plus proche de tes autres réglages.</p>
      ) : null}
      <Choice<number> label="Temps de réponse" value={screen.ms ?? 0} onChange={set('ms')} options={[ANY, ...MS_STEPS.map((ms) => ({ value: ms, label: `${ms} ms ou moins` }))]} />
      <Choice<Panel | ''> label="Dalle" value={screen.panel ?? ''} onChange={set('panel')} options={[{ value: '', label: 'Peu importe' }, ...PANELS.map((p) => ({ value: p, label: PANEL_LABEL[p] }))]} />
      <Choice<Ratio | ''> label="Format" value={screen.ratio ?? ''} onChange={set('ratio')} options={[{ value: '', label: 'Peu importe' }, ...RATIOS.map((r) => ({ value: r, label: RATIO_LABEL[r] }))]} />
      <Choice<number> label="Taille" value={screen.inches ?? 0} onChange={set('inches')} options={[ANY, ...[24, 27, 32, 34, 49].map((n) => ({ value: n, label: `${n} pouces` }))]} />
      <Choice<number> label="Prix, à partir de" value={screen.priceMin ?? 0} onChange={set('priceMin')} options={[ANY, ...[150, 300, 500].map((n) => ({ value: n, label: `${n} €` }))]} />
      <Choice<number> label="Prix, jusqu’à" value={screen.priceMax ?? 0} onChange={set('priceMax')} options={[ANY, ...[150, 250, 400, 700, 1000].map((n) => ({ value: n, label: `${n} €` }))]} />
      <p className="note">Le temps de réponse compte seulement quand le fabricant publie le chiffre gris à gris ; sinon l’écran ne passe pas ce filtre.</p>
      {count > 0 && (
        <Button kind="quiet" onClick={() => setPrefs({ screen: Object.fromEntries(Object.entries(screen).filter(([k]) => !(SCREEN_FILTERS as readonly string[]).includes(k))) })}>
          Effacer les filtres de l’écran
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
  if (!line) return null
  const { hz, panel, ms, res } = line.item.shape
  const spec = [panel && (panel === 'oled' ? 'OLED' : PANEL_LABEL[panel]), hz && `${hz} Hz`, ms !== undefined && `${String(ms).replace('.', ',')} ms gris à gris`].filter(Boolean).join(', ')
  const misses = imposed ? [] : screenMisses(line.item, line.price, prefs.screen)
  const games = prefs.usage === 'jeux' || prefs.usage === 'esport' || prefs.usage === 'stream'

  return (
    <section className="group screenfit" aria-labelledby="screenfit-title">
      <h2 id="screenfit-title">Ton écran et ton PC</h2>
      <p>
        {line.item.brand} {line.item.name} : {spec || 'fiche incomplète'}.
      </p>
      {misses.length > 0 && <p className="note">Aucun écran vendu dans tes magasins ne coche tout : celui-ci n’a pas {misses.join(', ')}.</p>}
      {!hz ? (
        <p className="note">Fréquence de cet écran : donnée indisponible.</p>
      ) : !games ? null : parts.gpu.vendor === 'integre' ? (
        <p className="note">Sans carte graphique dédiée, pas d’estimation en jeu.</p>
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
      {hz && games && <p className="note">Estimé d’après des tests publiés, en réglages bas pour l’esport et élevés sinon. Le détail par jeu est dans l’étape PC.</p>}
    </section>
  )
}
