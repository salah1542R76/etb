import { useEffect, useState } from 'react'
import { splitTotal } from '../core/budget'
import { customise } from '../core/composer'
import { DEFAULT_PREFS, STORES, type Prefs, type Store } from '../core/model'
import { PRESETS, claimText, type Preset } from '../core/presets'
import { STORE_INFO } from '../core/stores'
import { useWorkspace } from '../state/workspace'
import { AestheticChoice } from './aesthetic'
import { Assistant } from './assistant'
import { Button, Choice, Money, Toggle } from './controls'
import { OwnedEditor } from './owned'

export function Needs() {
  const prefs = useWorkspace((s) => s.prefs)
  const setPrefs = useWorkspace((s) => s.setPrefs)
  const setStep = useWorkspace((s) => s.setStep)
  const applyPreset = useWorkspace((s) => s.applyPreset)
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
        <h1 tabIndex={-1}>Quel PC te faut-il ?</h1>
        <p>Un budget, des goûts, des magasins. Établi choisit des pièces qui vont ensemble.</p>
      </header>

      <ReadyConfigs onPick={applyPreset} />

      <section className="group">
        <Money label="Budget du PC" value={prefs.budget} min={300} max={5000} onChange={set('budget')} big />
        <Money label="Budget du reste (écran, bureau, chaise…)" value={prefs.gearBudget} min={0} max={4000} onChange={set('gearBudget')} />
        <Money label="Ou un budget total, réparti pour toi" value={prefs.budget + prefs.gearBudget} min={400} max={8000} step={100} onChange={(total) => setPrefs(splitTotal(total, prefs.usage, prefs.resolution))} />
        <p className="note">Le PC prend la plus grande part ; plus le budget monte, plus l’écran, le bureau et la chaise en reçoivent.</p>
      </section>

      <Assistant label="Dis-le avec tes mots" example="MSI blanc, RTX 5070, 1200 €, pour jouer à CS2" />

      <section className="group">
        <Choice
          label="Tu vas surtout"
          value={prefs.usage}
          onChange={set('usage')}
          options={[
            { value: 'jeux', label: 'Jouer' },
            { value: 'esport', label: 'Esport' },
            { value: 'stream', label: 'Streamer' },
            { value: 'creation', label: 'Créer' },
            { value: 'rendu3d', label: 'Rendu 3D' },
            { value: 'bureau', label: 'Travailler' },
            { value: 'ia', label: 'Faire de l’IA' },
          ]}
        />
        {games && (
          <Choice
            label="Netteté visée"
            value={prefs.resolution}
            onChange={set('resolution')}
            options={[
              { value: '1080p', label: '1080p', hint: 'net' },
              { value: '1440p', label: '1440p', hint: 'très net' },
              { value: '4k', label: '4K', hint: 'ultra net' },
            ]}
          />
        )}
      </section>

      <section className="group">
        {/* Esthétique (ajout) : avant la couleur, que le style règle. */}
        <AestheticChoice />
        <Choice
          label="Couleur"
          value={prefs.color}
          onChange={set('color')}
          options={[
            { value: 'indifferent', label: 'Peu importe' },
            { value: 'noir', label: 'Noir' },
            { value: 'blanc', label: 'Blanc' },
          ]}
        />
        <Choice
          label="Carte graphique"
          value={prefs.gpuBrand}
          onChange={set('gpuBrand')}
          options={[
            { value: 'indifferent', label: 'Peu importe' },
            { value: 'nvidia', label: 'Nvidia' },
            { value: 'amd', label: 'AMD' },
            { value: 'intel', label: 'Intel' },
          ]}
        />
        <fieldset className="field">
          <legend>En plus</legend>
          <div className="switches">
            <Toggle label="Silencieux" checked={prefs.quiet} onChange={set('quiet')} />
            <Toggle label="Compact" checked={prefs.compact} onChange={set('compact')} />
            <Toggle label="Wifi" checked={prefs.wifi} onChange={set('wifi')} />
          </div>
        </fieldset>
      </section>

      <details className="group more">
        <summary>Plus de réglages</summary>
        <Choice
          label="Processeur"
          value={prefs.cpuBrand}
          onChange={set('cpuBrand')}
          options={[
            { value: 'indifferent', label: 'Peu importe' },
            { value: 'amd', label: 'AMD' },
            { value: 'intel', label: 'Intel' },
          ]}
        />
        <Choice
          label="Lumières"
          value={prefs.rgb}
          onChange={set('rgb')}
          options={[
            { value: 'indifferent', label: 'Peu importe' },
            { value: 'oui', label: 'Oui' },
            { value: 'non', label: 'Non' },
          ]}
        />
        <Choice
          label="Mémoire, au moins"
          value={prefs.minRam}
          onChange={set('minRam')}
          options={[
            { value: 16, label: '16 Go' },
            { value: 32, label: '32 Go' },
            { value: 64, label: '64 Go' },
          ]}
        />
        <Choice
          label="Stockage, au moins"
          value={prefs.minStorage}
          onChange={set('minStorage')}
          options={[
            { value: 500, label: '500 Go' },
            { value: 1000, label: '1 To' },
            { value: 2000, label: '2 To' },
          ]}
        />
      </details>

      {/* Déjà à toi */}
      <OwnedEditor />

      <section className="group">
        <fieldset className="field">
          <legend>Où acheter</legend>
          <div className="switches">
            {STORES.map((store) => (
              <Toggle key={store} label={STORE_INFO[store].label} hint={STORE_INFO[store].kind} checked={prefs.stores.includes(store)} disabled={prefs.stores.length === 1 && prefs.stores.includes(store)} onChange={(on) => toggleStore(store, on)} />
            ))}
          </div>
          <p className="note">Coche un seul magasin, deux, ou les trois. Il en faut au moins un.</p>
        </fieldset>
      </section>

      <div className="step__foot">
        <Button kind="primary" onClick={() => setStep('pc')}>
          Voir mon PC
        </Button>
      </div>
    </div>
  )
}

/**
 * Configs prêtes. L'estimation de chaque config de jeu est recalculée pour la config que le preset composera,
 * avec les pièces déjà à toi : neuf compositions, faites après l'affichage pour ne pas retarder la page.
 */
function ReadyConfigs({ onPick }: { onPick: (prefs: Partial<Prefs>) => void }) {
  const owned = useWorkspace((s) => s.prefs.owned)
  const [claims, setClaims] = useState<Record<string, string>>({})
  const key = JSON.stringify(owned ?? {})
  useEffect(() => {
    const id = setTimeout(() => {
      const mine = JSON.parse(key) as Prefs['owned']
      setClaims(Object.fromEntries(PRESETS.flatMap((p) => (p.claim ? [[p.id, claimText(p.claim, customise({ ...DEFAULT_PREFS, ...p.prefs, owned: mine }, {}).parts)]] : []))))
    }, 0)
    return () => clearTimeout(id)
  }, [key])
  const card = (p: Preset) => (
    <li key={p.id}>
      <button type="button" data-sound="win" onClick={() => onPick(p.prefs)}>
        {p.label}
        <small>{p.hint}</small>
        {p.claim && <span className="presets__claim">{claims[p.id] ?? 'Estimation en cours…'}</span>}
      </button>
    </li>
  )
  return (
    <section className="ready" aria-labelledby="ready-title">
      <h2 id="ready-title">Configs prêtes</h2>
      <p className="note">Un point de départ que tu ajustes ensuite. Tes pièces déjà à toi restent. Les FPS sont estimés pour la config composée, d’après des tests publiés.</p>
      <ul className="presets presets--ready" aria-label="Configs prêtes pour jouer">
        {PRESETS.filter((p) => p.claim).map(card)}
      </ul>
      <ul className="presets" aria-label="Autres usages">
        {PRESETS.filter((p) => !p.claim).map(card)}
      </ul>
    </section>
  )
}
