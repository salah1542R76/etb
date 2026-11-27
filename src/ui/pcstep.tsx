import { colorGaps, unmet } from '../core/composer'
import { LESSONS, gamingTarget, yearlyPower } from '../core/lessons'
import { STORES } from '../core/model'
import { ownedParts } from '../core/owned'
import { euros } from '../core/money'
import { STORE_INFO } from '../core/stores'
import { useReveal } from '../state/access'
import { useWorkspace } from '../state/workspace'
import { AssemblyEntry } from './assembly'
import { Assistant } from './assistant'
import { Button, Meter } from './controls'
import { FinishList } from './finish'
import { FpsPanel } from './fpspanel'
import { GpuCompareButton } from './gpucompare'
import { PartRow } from './partrow'
import { PartSearch } from './partsearch'
import { OwnedNotes, OwnedRow } from './owned'
import { Unlock } from './wallet'

export function PcStep() {
  const { sees } = useReveal()
  const build = useWorkspace((s) => s.build)
  const prefs = useWorkspace((s) => s.prefs)
  const custom = useWorkspace((s) => s.custom)
  const choice = useWorkspace((s) => s.choice)
  const resetParts = useWorkspace((s) => s.resetParts)
  const setPrefs = useWorkspace((s) => s.setPrefs)
  const setStep = useWorkspace((s) => s.setStep)
  const outside = STORES.filter((s) => !prefs.stores.includes(s))
  const used = build.lines.reduce((n, l) => n + (l.store === 'leboncoin' ? l.price : 0), 0)
  const missed = unmet(build.parts, prefs)
  const gaps = colorGaps(build.parts, prefs.color, ownedParts(prefs))
  const own = Object.keys(custom).length > 0 || build.lines.some((l) => choice[l.part.id])

  return (
    <div className="step">
      <header className="step__head">
        <h1 tabIndex={-1}>Ton PC, environ {euros(build.total)}</h1>
        <p>{prefs.usage === 'jeux' || prefs.usage === 'stream' || prefs.usage === 'esport' ? `${gamingTarget(build.parts)}.` : 'Toutes les pièces sont compatibles entre elles.'}</p>
        <Meter total={build.total} budget={prefs.budget} missing={build.missing} />
        <p className="note">Environ {euros(yearlyPower(build.parts))} d’électricité par an, à trois heures par jour et 0,25 € le kWh.</p>
        {used > 0 && <p className="note">Dont {euros(used)} d’occasion sur Leboncoin, prix estimés. Décoche Leboncoin pour tout acheter neuf.</p>}
        {missed.length > 0 && <p className="note">Pas possible avec ce budget et ces magasins : {missed.join(', ')}.</p>}
        {gaps.length > 0 && (
          <p className="note">
            Pas en {prefs.color} : {gaps.map((k) => LESSONS[k].title.toLowerCase()).join(', ')}. Cette couleur dépasse ton budget ou n’est pas vendue dans tes magasins.
          </p>
        )}
      </header>

      <OwnedNotes />

      {/* En haut : sur téléphone, les résultats restent visibles au-dessus du clavier. */}
      <PartSearch first="pc" />

      {build.missing > 0 && (
        <div className="alert" role="status">
          <p>{own ? 'Tes choix dépassent le budget.' : 'C’est la config la moins chère possible avec ces réglages.'}</p>
          <div className="alert__acts">
            {own && <Button onClick={resetParts}>Revenir à la proposition</Button>}
            {!own && outside.map((store) => (
              <Button key={store} onClick={() => setPrefs({ stores: STORES.filter((s) => s === store || prefs.stores.includes(s)) })}>
                Ajouter {STORE_INFO[store].label}
              </Button>
            ))}
            <Button onClick={() => setPrefs({ budget: Math.ceil(build.total / 50) * 50 })}>Monter le budget à {euros(Math.ceil(build.total / 50) * 50)}</Button>
          </div>
        </div>
      )}

      <Unlock focus={['pc']} title="Débloque ton PC" />

      <ul className="rows">
        {build.lines.map((line) => (
          line.owned ? <OwnedRow key={line.part.kind} line={line} /> : <PartRow key={line.part.kind} line={line} locked={!sees(line.part.kind)} />
        ))}
      </ul>
      {own && build.missing === 0 && (
        <Button kind="quiet" onClick={resetParts}>
          Revenir à la proposition d’Établi
        </Button>
      )}

      {/* Esthétique (ajout) : finitions payées sur le reste du budget. */}
      <FinishList />
      <AssemblyEntry />

      {/* Comparateur : catalogue public, la carte du PC est déjà visible dans l'aperçu. */}
      <GpuCompareButton />
      {prefs.usage !== 'bureau' && <FpsPanel />}

      <Assistant label="Changer quelque chose" example="Plus silencieux, et 32 Go de mémoire" />

      {/* Publicité pour un autre site du même éditeur : signalée comme telle. */}
      <a className="promo" href="https://tikwave.fr/?utm_source=etbpc" target="_blank" rel="noopener">
        <img src="/tikwave.jpg" alt="Page d’accueil de TikWave : les sons TikTok, sans la vidéo" width={390} height={560} loading="lazy" decoding="async" />
        <span className="promo__text">
          <span className="promo__tag">Publicité</span>
          <strong>TikWave</strong>
          <span>Tes sons TikTok en playlist, sans la vidéo, même écran éteint.</span>
          <span className="promo__go">L’obtenir maintenant</span>
        </span>
      </a>

      <div className="step__foot">
        <Button kind="primary" onClick={() => setStep('setup')}>
          Choisir le setup
        </Button>
      </div>
    </div>
  )
}
