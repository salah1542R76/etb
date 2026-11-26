import type { CSSProperties } from 'react'
import { installable } from '../core/games'
import { SYSTEM_GB, fill, usableGb } from '../core/storage'
import { usePlay } from '../state/play'

const go = (n: number) => `${n.toLocaleString('fr-FR')} Go`

/** Jauge du SSD : Windows, puis chaque jeu posé dessus. On ajoute et on retire des jeux pour sentir la place. */
export function StorageGauge({ gb }: { gb: number }) {
  const installed = usePlay((s) => s.installed)
  const toggle = usePlay((s) => s.toggleInstalled)
  const clear = usePlay((s) => s.clearInstalled)
  const f = fill(gb, installed)
  const total = Math.max(f.capacity, f.used)
  const share = (n: number) => `${(n / total) * 100}%`

  return (
    <section className="storage" aria-label="Place sur le disque">
      <h2>Combien de jeux tiennent ?</h2>
      <p className="storage__sum" role="status">
        <strong>{go(f.used)}</strong> utilisés sur {go(f.capacity)}
        {f.over ? <span className="storage__warn"> : il manque {go(f.missing)}</span> : <span>, reste {go(f.free)}</span>}
      </p>
      <div className="gauge" role="img" aria-label={`${f.pct} % du disque rempli`} data-over={f.over || undefined}>
        <span className="gauge__part" style={{ width: share(SYSTEM_GB), '--tone': 'var(--color-muted)' } as CSSProperties} title="Windows" />
        {f.games.map((g) => (
          <span key={g.id} className="gauge__part" style={{ width: share(g.size!.gb), '--tone': g.accent } as CSSProperties} title={`${g.name}, ${go(g.size!.gb)}`} />
        ))}
      </div>
      <p className="note">
        Un disque de {gb >= 1000 ? `${gb / 1000} To` : `${gb} Go`} affiche {go(usableGb(gb))} dans Windows : c’est une affaire de comptage, pas une perte. Windows 11 en prend au moins {SYSTEM_GB}.
      </p>
      <ul className="games" aria-label="Jeux à poser sur le disque">
        {installable().map((g) => {
          const on = installed.includes(g.id)
          const room = on || f.fits(g)
          return (
            <li key={g.id}>
              <label className="game" data-on={on || undefined} data-full={!room || undefined}>
                <input type="checkbox" checked={on} onChange={() => toggle(g.id)} />
                <span className="game__dot" style={{ '--tone': g.accent } as CSSProperties} />
                <span className="game__name">
                  {g.name}
                  {!room && <span className="visually-hidden">, ne tient plus sur ce disque</span>}
                </span>
                <span className="game__size">
                  {g.size!.basis === 'approx' ? 'environ ' : ''}
                  {go(g.size!.gb)}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      <div className="acts">
        <button type="button" className="btn" data-sound="close" onClick={clear} disabled={installed.length === 0}>
          Tout retirer
        </button>
      </div>
      <details className="more">
        <summary>D’où viennent les tailles</summary>
        <ul className="sources">
          {installable().map((g) => (
            <li key={g.id}>
              {g.size!.url ? (
                <a href={g.size!.url} target="_blank" rel="noopener noreferrer">
                  {g.name}
                </a>
              ) : (
                g.name
              )}
              {` : ${g.size!.source}${g.size!.basis === 'approx' ? ' (approximatif)' : ''}`}
            </li>
          ))}
          <li>Les tailles réelles montent avec les mises à jour. Ce sont celles demandées au départ.</li>
        </ul>
      </details>
    </section>
  )
}
