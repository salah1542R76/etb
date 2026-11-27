import type { CSSProperties } from 'react'
import { installable } from '../core/games'
import { SYSTEM_GB, fill, usableGb } from '../core/storage'
import { usePlay } from '../state/play'
import { num, t as tr } from '../i18n'
import { useT } from '../i18n/react'

const go = (n: number) => tr('unit.gb', { n: num(n) })

/** Jauge du SSD : Windows, puis chaque jeu posé dessus. On ajoute et on retire des jeux pour sentir la place. */
export function StorageGauge({ gb }: { gb: number }) {
  const installed = usePlay((s) => s.installed)
  const toggle = usePlay((s) => s.toggleInstalled)
  const clear = usePlay((s) => s.clearInstalled)
  const f = fill(gb, installed)
  const total = Math.max(f.capacity, f.used)
  const share = (n: number) => `${(n / total) * 100}%`
  const t = useT()

  return (
    <section className="storage" aria-label={t('storage.label')}>
      <h2>{t('storage.title')}</h2>
      <p className="storage__sum" role="status">
        <strong>{go(f.used)}</strong> {t('storage.usedOf', { total: go(f.capacity) })}
        {f.over ? <span className="storage__warn">{t('storage.missing', { n: go(f.missing) })}</span> : <span>{t('storage.free', { n: go(f.free) })}</span>}
      </p>
      <div className="gauge" role="img" aria-label={t('storage.pct', { n: f.pct })} data-over={f.over || undefined}>
        <span className="gauge__part" style={{ width: share(SYSTEM_GB), '--tone': 'var(--color-muted)' } as CSSProperties} title="Windows" />
        {f.games.map((g) => (
          <span key={g.id} className="gauge__part" style={{ width: share(g.size!.gb), '--tone': g.accent } as CSSProperties} title={`${g.name}, ${go(g.size!.gb)}`} />
        ))}
      </div>
      <p className="note">{t('storage.note', { disk: gb >= 1000 ? t('unit.tb', { n: gb / 1000 }) : t('unit.gb', { n: gb }), shown: go(usableGb(gb)), system: SYSTEM_GB })}</p>
      <ul className="games" aria-label={t('storage.games')}>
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
                  {!room && <span className="visually-hidden">{t('storage.full')}</span>}
                </span>
                <span className="game__size">
                  {g.size!.basis === 'approx' ? t('storage.about') : ''}
                  {go(g.size!.gb)}
                </span>
              </label>
            </li>
          )
        })}
      </ul>
      <div className="acts">
        <button type="button" className="btn" data-sound="close" onClick={clear} disabled={installed.length === 0}>
          {t('storage.clear')}
        </button>
      </div>
      <details className="more">
        <summary>{t('storage.sources')}</summary>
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
              {t('storage.source', { text: `${g.size!.source}${g.size!.basis === 'approx' ? t('storage.approx') : ''}` })}
            </li>
          ))}
          <li>{t('storage.updates')}</li>
        </ul>
      </details>
    </section>
  )
}
