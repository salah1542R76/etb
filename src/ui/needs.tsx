import { useEffect, useState } from 'react'
import { splitTotal } from '../core/budget'
import { customise } from '../core/composer'
import { DEFAULT_PREFS, STORES, type Prefs, type Store } from '../core/model'
import { PRESETS, claimText, type Preset } from '../core/presets'
import { STORE_INFO } from '../core/stores'
import { useWorkspace } from '../state/workspace'
import { AestheticChoice } from './aesthetic'
import { AiPick } from './aipick'
import { Assistant } from './assistant'
import { Button, Choice, Money, Toggle } from './controls'
import { OwnedEditor } from './owned'
import { Rail } from './rail'
import { useLang, useT } from '../i18n/react'

export function Needs() {
  const prefs = useWorkspace((s) => s.prefs)
  const setPrefs = useWorkspace((s) => s.setPrefs)
  const setStep = useWorkspace((s) => s.setStep)
  const applyPreset = useWorkspace((s) => s.applyPreset)
  const t = useT()
  const set =
    <K extends keyof Prefs>(key: K) =>
    (value: Prefs[K]) =>
      setPrefs({ [key]: value } as Partial<Prefs>)

  const toggleStore = (store: Store, on: boolean) => {
    const next = STORES.filter((s) => (s === store ? on : prefs.stores.includes(s)))
    if (next.length) setPrefs({ stores: next })
  }
  const games = prefs.usage === 'jeux' || prefs.usage === 'stream' || prefs.usage === 'esport'

  return (
    <div className="step">
      <header className="step__head">
        <h1 tabIndex={-1}>{t('needs.title')}</h1>
        <p>{t('needs.lead')}</p>
      </header>

      <ReadyConfigs onPick={applyPreset} />

      <section className="group">
        <Money label={t('needs.budget')} value={prefs.budget} min={300} max={5000} onChange={set('budget')} big />
        <Money label={t('needs.gearBudget')} value={prefs.gearBudget} min={0} max={4000} onChange={set('gearBudget')} />
        <Money label={t('needs.total')} value={prefs.budget + prefs.gearBudget} min={400} max={8000} step={100} onChange={(total) => setPrefs(splitTotal(total, prefs.usage, prefs.resolution))} />
        <p className="note">{t('needs.split')}</p>
      </section>

      <AiPick onDone={() => setStep('pc')} />

      <Assistant label={t('needs.ask')} example={t('needs.askExample')} />

      <section className="group">
        <Choice
          label={t('needs.usage')}
          value={prefs.usage}
          onChange={set('usage')}
          options={[
            { value: 'jeux', label: t('usage.jeux') },
            { value: 'esport', label: t('usage.esport') },
            { value: 'stream', label: t('usage.stream') },
            { value: 'creation', label: t('usage.creation') },
            { value: 'rendu3d', label: t('usage.rendu3d') },
            { value: 'bureau', label: t('usage.bureau') },
            { value: 'ia', label: t('usage.ia') },
          ]}
        />
        {games && (
          <Choice
            label={t('needs.res')}
            value={prefs.resolution}
            onChange={set('resolution')}
            options={[
              { value: '1080p', label: '1080p', hint: t('needs.sharp') },
              { value: '1440p', label: '1440p', hint: t('needs.verySharp') },
              { value: '4k', label: '4K', hint: t('needs.ultraSharp') },
            ]}
          />
        )}
      </section>

      <section className="group">
        {/* Esthétique (ajout) : avant la couleur, que le style règle. */}
        <AestheticChoice />
        <Choice
          label={t('needs.color')}
          value={prefs.color}
          onChange={set('color')}
          options={[
            { value: 'indifferent', label: t('common.any') },
            { value: 'noir', label: t('color.noir') },
            { value: 'blanc', label: t('color.blanc') },
          ]}
        />
        <Choice
          label={t('needs.gpu')}
          value={prefs.gpuBrand}
          onChange={set('gpuBrand')}
          options={[
            { value: 'indifferent', label: t('common.any') },
            { value: 'nvidia', label: 'Nvidia' },
            { value: 'amd', label: 'AMD' },
            { value: 'intel', label: 'Intel' },
          ]}
        />
        <fieldset className="field">
          <legend>{t('needs.extras')}</legend>
          <div className="switches">
            <Toggle label={t('needs.quiet')} checked={prefs.quiet} onChange={set('quiet')} />
            <Toggle label={t('needs.compact')} checked={prefs.compact} onChange={set('compact')} />
            <Toggle label={t('needs.wifi')} checked={prefs.wifi} onChange={set('wifi')} />
          </div>
        </fieldset>
      </section>

      <details className="group more">
        <summary>{t('needs.more')}</summary>
        <Choice
          label={t('needs.cpu')}
          value={prefs.cpuBrand}
          onChange={set('cpuBrand')}
          options={[
            { value: 'indifferent', label: t('common.any') },
            { value: 'amd', label: 'AMD' },
            { value: 'intel', label: 'Intel' },
          ]}
        />
        <Choice
          label={t('needs.rgb')}
          value={prefs.rgb}
          onChange={set('rgb')}
          options={[
            { value: 'indifferent', label: t('common.any') },
            { value: 'oui', label: t('common.yes') },
            { value: 'non', label: t('common.no') },
          ]}
        />
        <Choice
          label={t('needs.minRam')}
          value={prefs.minRam}
          onChange={set('minRam')}
          options={[
            { value: 16, label: t('unit.gb', { n: 16 }) },
            { value: 32, label: t('unit.gb', { n: 32 }) },
            { value: 64, label: t('unit.gb', { n: 64 }) },
          ]}
        />
        <Choice
          label={t('needs.minStorage')}
          value={prefs.minStorage}
          onChange={set('minStorage')}
          options={[
            { value: 500, label: t('unit.gb', { n: 500 }) },
            { value: 1000, label: t('unit.tb', { n: 1 }) },
            { value: 2000, label: t('unit.tb', { n: 2 }) },
          ]}
        />
      </details>

      {/* Déjà à toi */}
      <OwnedEditor />

      <section className="group">
        <fieldset className="field">
          <legend>{t('needs.stores')}</legend>
          <div className="switches">
            {STORES.map((store) => (
              <Toggle key={store} label={STORE_INFO[store].label} hint={STORE_INFO[store].kind} checked={prefs.stores.includes(store)} disabled={prefs.stores.length === 1 && prefs.stores.includes(store)} onChange={(on) => toggleStore(store, on)} />
            ))}
          </div>
          <p className="note">{t('needs.storesNote')}</p>
        </fieldset>
      </section>

      <div className="step__foot">
        <Button kind="primary" onClick={() => setStep('pc')}>
          {t('needs.next')}
        </Button>
      </div>
    </div>
  )
}

/** Estimations déjà calculées, par langue et pièces à toi : revenir sur l'étape ne refait rien. */
const CLAIMS = new Map<string, Record<string, string>>()

/**
 * Configs prêtes. L'estimation de chaque config de jeu est recalculée pour la config que le preset composera,
 * avec les pièces déjà à toi : neuf compositions, faites après l'affichage pour ne pas retarder la page.
 */
function ReadyConfigs({ onPick }: { onPick: (prefs: Partial<Prefs>) => void }) {
  const owned = useWorkspace((s) => s.prefs.owned)
  const t = useT()
  const lang = useLang()
  const key = JSON.stringify(owned ?? {})
  const cacheKey = `${lang}:${key}`
  const [claims, setClaims] = useState<Record<string, string>>(() => CLAIMS.get(cacheKey) ?? {})
  useEffect(() => {
    const done = CLAIMS.get(cacheKey)
    if (done) return setClaims(done)
    setClaims({})
    const mine = JSON.parse(key) as Prefs['owned']
    const todo = PRESETS.filter((p) => p.claim)
    const found: Record<string, string> = {}
    let id = 0
    // Une composition par tâche : sur un téléphone lent, les neuf d'un coup gelaient la page une demi-seconde.
    const next = (i: number) => {
      id = window.setTimeout(() => {
        const p = todo[i]!
        found[p.id] = claimText(p.claim!, customise({ ...DEFAULT_PREFS, ...p.prefs, owned: mine }, {}).parts)
        setClaims({ ...found })
        if (i + 1 < todo.length) next(i + 1)
        else CLAIMS.set(cacheKey, found)
      }, 0)
    }
    next(0)
    return () => clearTimeout(id)
    // La langue aussi (dans cacheKey) : le texte de l'estimation est écrit dans la langue courante.
  }, [cacheKey, key])
  const card = (p: Preset) => (
    <li key={p.id}>
      <button type="button" data-sound="win" onClick={() => onPick(p.prefs)}>
        {p.label}
        <small>{p.hint}</small>
        {p.claim && <span className="presets__claim">{claims[p.id] ?? t('ready.loading')}</span>}
      </button>
    </li>
  )
  return (
    <section className="ready" aria-labelledby="ready-title">
      <h2 id="ready-title">{t('ready.title')}</h2>
      <p className="note">{t('ready.note')}</p>
      <Rail className="presets presets--ready" label={t('ready.gaming')}>
        {PRESETS.filter((p) => p.claim).map(card)}
      </Rail>
      <Rail className="presets" label={t('ready.other')}>
        {PRESETS.filter((p) => !p.claim).map(card)}
      </Rail>
    </section>
  )
}
