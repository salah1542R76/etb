import { estimate, verdict, type Estimate } from '../core/fps'
import { GAMES, findGame, type Game, type Quality } from '../core/games'
import type { Gpu, Resolution } from '../core/model'
import { findPart } from '../core/parts'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { SimPreview } from '../scene/simhost'
import { Choice } from './controls'

const QUALITY_LABELS: Record<Quality, string> = { bas: 'Bas', moyen: 'Moyen', eleve: 'Élevé', ultra: 'Ultra' }
const RES_LABELS: Record<Resolution, string> = { '1080p': '1080p', '1440p': '1440p', '4k': '4K' }
const LIMITS = { carte: 'La carte graphique est ce qui limite.', processeur: 'Le processeur est ce qui limite : une plus grosse carte ne changerait presque rien.', plafond: 'Le jeu lui-même plafonne les images par seconde.' } as const
const SHORT_LIMITS = { carte: '', processeur: 'limite processeur', plafond: 'plafond du jeu' } as const

/** Pourquoi une ligne n'a pas de chiffre, en quelques mots ; le détail est dans « D'où viennent ces chiffres ». */
const why = (g: Game) => (!g.pc ? 'Pas sur PC' : g.noData || !g.anchors.length ? 'Pas de mesure comparable publiée' : 'Pas de mesure proche pour cette carte')

/** La carte de la mesure de référence, telle que testée. */
const testedCard = (e: Estimate) => {
  const p = findPart(e.anchor.gpu)
  return e.anchor.proxy ?? (p?.kind === 'gpu' ? `${p.chip} ${p.vram} Go` : e.anchor.gpu)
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

  if (parts.gpu.vendor === 'integre') {
    return (
      <section className="fps">
        <h2>Combien d’images par seconde ?</h2>
        <p className="note">Sans carte graphique dédiée, ce PC convient aux petits jeux seulement. Les estimations se font avec une carte graphique.</p>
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
    <section className="fps" aria-label="Images par seconde">
      <h2>Combien d’images par seconde ?</h2>
      <p className="note">Estimé d’après des tests publiés, pour la carte et le processeur de ce PC. 60 images par seconde, c’est fluide ; au-delà de 144, c’est l’idéal en esport.</p>
      <Choice<Resolution>
        label="Netteté de l’écran"
        value={res}
        onChange={setRes}
        options={[{ value: '1080p', label: '1080p' }, { value: '1440p', label: '1440p' }, { value: '4k', label: '4K' }]}
      />
      <Choice<Quality> label="Qualité des images" value={quality} onChange={setQuality} options={(Object.keys(QUALITY_LABELS) as Quality[]).map((q) => ({ value: q, label: QUALITY_LABELS[q] }))} />

      <ul className="fpslist">
        {shown.map(({ g, e }) => {
          const v = e && verdict(e.fps)
          return (
            <li key={g.id}>
              <button type="button" className="fpsrow" aria-pressed={game === g.id} data-tone={v?.tone} data-sound="select" aria-disabled={!e} onClick={() => choose(g, e)}>
                <span className="fpsrow__name">
                  {g.name}
                  <br />
                  {/* La fourchette et la limite sous le nom : à droite, un mot court pour laisser la place au nom sur téléphone. */}
                  <small className="note">{e ? `${e.low} à ${e.high} images/s${e.limit !== 'carte' ? `, ${SHORT_LIMITS[e.limit]}` : ''}` : why(g)}</small>
                </span>
                {e ? (
                  <>
                    <span className="fpsrow__fps">
                      {e.fps}
                      <small> images/s</small>
                    </span>
                    <span className="fpsrow__verdict">{v!.label}</span>
                  </>
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>

      {sel && current && (
        <div className="fpscard">
          <SimPreview label={`Mini-simulation de ${sel.name} à ${current.fps} images par seconde`} />
          <p className="note">
            Illustration dessinée ici, pas le vrai jeu : elle montre la fluidité de {current.fps} images par seconde.
            {!hasScreen && ' Ajoute un écran à ton setup pour la voir en 3D.'}
          </p>
          <p>
            <strong>{current.fps} images par seconde</strong>, sans doute entre {current.low} et {current.high}.{' '}
            {current.basis === 'proche'
              ? 'C’est la mesure publiée pour cette carte, à ce réglage.'
              : ownCard(current, parts.gpu) && current.anchor.res === res && current.anchor.quality === quality
                ? `La mesure publiée pour ta carte à ce réglage est de ${current.anchor.fps.toLocaleString('fr-FR')} images/s ; ${current.limit === 'plafond' ? 'le jeu plafonne' : 'ton processeur la ramène'} à environ ${current.fps}.`
                : ownCard(current, parts.gpu)
                  ? 'Estimé à partir de la mesure de ta carte à un autre réglage.'
                  : 'Estimé à partir de la mesure la plus proche.'}
          </p>
          <p className="note">
            Mesure de référence : {testedCard(current)}, {RES_LABELS[current.anchor.res]}, réglage {QUALITY_LABELS[current.anchor.quality]}, {current.anchor.fps.toLocaleString('fr-FR')} images/s
            {current.upscaled && ', avec upscaling'}
            {sel.rtUltra && current.anchor.quality === 'ultra' && ', avec ray tracing'} ({current.anchor.source.name}).
            {current.anchor.proxy && ' Carte voisine de la tienne : le chiffre reste une estimation.'}
          </p>
          <p className="note">
            {LIMITS[current.limit]}
            {current.estimatedCap && ' Cette limite est un ordre de grandeur, pas une mesure.'} {sel.load}
          </p>
          {sel.caveat && <p className="note">À savoir : {sel.caveat}</p>}
        </div>
      )}

      <details className="more">
        <summary>D’où viennent ces chiffres</summary>
        <p className="note">
          Chaque chiffre part d’une mesure publiée par un testeur reconnu. Si ta carte a été testée à ce réglage, on affiche cette mesure telle quelle. Sinon, on part des cartes testées les plus proches en puissance, chez le même testeur, puis on ajuste à la résolution et à la qualité. Le processeur peut plafonner le résultat. La fourchette fait environ 10 % autour d’une mesure sur la même carte ; elle s’élargit jusqu’à plus de 50 % quand on s’éloigne des cartes testées, quand la mesure est ancienne ou quand la limite du processeur n’est qu’un ordre de grandeur. C’est une estimation, pas un test de ton PC.
        </p>
        {shown.some(({ g }) => g.noData) && (
          <ul className="sources">
            {shown
              .filter(({ g }) => g.noData)
              .map(({ g }) => (
                <li key={g.id}>
                  {g.name} : {g.noData}
                </li>
              ))}
          </ul>
        )}
        <ul className="sources">
          {shown
            .filter(({ g }) => g.anchors.length > 0)
            .map(({ g }) => (
              <li key={g.id}>
                {g.name} :{' '}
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
