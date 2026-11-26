import { estimate, verdict } from '../core/fps'
import { GAMES, findGame, type Game, type Quality } from '../core/games'
import type { Resolution } from '../core/model'
import { usePlay } from '../state/play'
import { useWorkspace } from '../state/workspace'
import { SimPreview } from '../scene/simhost'
import { Choice } from './controls'

const QUALITY_LABELS: Record<Quality, string> = { bas: 'Bas', moyen: 'Moyen', eleve: 'Élevé', ultra: 'Ultra' }
const LIMITS = { carte: 'La carte graphique est ce qui limite.', processeur: 'Le processeur est ce qui limite : une plus grosse carte ne changerait presque rien.', plafond: 'Le jeu lui-même plafonne les images par seconde.' } as const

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

  const shown = GAMES.filter((g) => g.inFpsList)
  const selected = game ? findGame(game) : undefined
  const current = selected && estimate(selected, parts, res, quality)

  const choose = (g: Game) => {
    if (!g.pc || g.anchors.length === 0) return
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
        {shown.map((g) => {
          const e = estimate(g, parts, res, quality)
          const v = e && verdict(e.fps)
          return (
            <li key={g.id}>
              <button type="button" className="fpsrow" aria-pressed={game === g.id} data-tone={v?.tone} data-sound="select" aria-disabled={!e} onClick={() => choose(g)}>
                <span className="fpsrow__name">{g.name}</span>
                {e ? (
                  <>
                    <span className="fpsrow__fps">
                      {e.fps}
                      <small> images/s</small>
                    </span>
                    <span className="fpsrow__verdict">{v!.label}</span>
                  </>
                ) : (
                  <span className="fpsrow__verdict">{!g.pc ? 'Pas sur PC' : g.anchors.length ? 'Trop loin des mesures' : 'Pas de mesure fiable'}</span>
                )}
              </button>
            </li>
          )
        })}
      </ul>

      {selected && current && (
        <div className="fpscard">
          <SimPreview label={`Mini-simulation de ${selected.name} à ${current.fps} images par seconde`} />
          <p className="note">
            Illustration dessinée ici, pas le vrai jeu : elle montre la fluidité de {current.fps} images par seconde.
            {!hasScreen && ' Ajoute un écran à ton setup pour la voir en 3D.'}
          </p>
          <p>
            <strong>{current.fps} images par seconde</strong>, entre {current.low} et {current.high}.{' '}
            {current.basis === 'proche' ? 'Très proche d’une mesure publiée sur la même carte.' : 'Calculé à partir de mesures sur une carte voisine.'}
          </p>
          <p className="note">
            {LIMITS[current.limit]} {selected.load}
          </p>
          {selected.caveat && <p className="note">À savoir : {selected.caveat}</p>}
        </div>
      )}

      {GAMES.some((g) => !g.pc && g.genre === 'aventure') && (
        <p className="note">GTA VI est annoncé sur consoles seulement : aucune version PC annoncée, donc aucune mesure et aucun chiffre ici.</p>
      )}

      <details className="more">
        <summary>D’où viennent ces chiffres</summary>
        <p className="note">
          Chaque chiffre part d’une mesure publiée par un testeur reconnu. On l’ajuste à la carte graphique de ce PC (puissance relative), à la résolution (nombre de points à dessiner) et à la qualité (écart typique entre réglages). Le processeur plafonne les jeux d’esport. C’est une estimation, pas un test de ton PC : compte une marge d’environ 20 %.
        </p>
        <ul className="sources">
          {shown
            .filter((g) => g.anchors.length > 0)
            .map((g) => (
              <li key={g.id}>
                {g.name} :{' '}
                {[...new Map(g.anchors.map((a) => [a.source.url, a.source])).values()].map((s, i) => (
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
