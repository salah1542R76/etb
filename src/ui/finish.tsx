import { pickFinish } from '../core/finish'
import { euros } from '../core/money'
import { useWorkspace } from '../state/workspace'
import { Price } from './controls'
import { Rail } from './rail'
import { useT } from '../i18n/react'

/** Rallonges gainées et ventilateurs lumineux, payés sur ce qui reste du budget du PC. Seulement en esthétique prioritaire. */
export function FinishList() {
  const prefs = useWorkspace((s) => s.prefs)
  const build = useWorkspace((s) => s.build)
  const t = useT()
  if (!prefs.aesthetic) return null
  const lines = pickFinish(build.parts, prefs, prefs.budget - build.total)
  const sum = lines.reduce((n, l) => n + l.price, 0)
  return (
    <section className="group finish" aria-labelledby="finish-title">
      <h2 id="finish-title">{t('finish.title')}</h2>
      {lines.length === 0 ? (
        <p className="note">{t('finish.none')}</p>
      ) : (
        <>
          <Rail className="finish__list rail__track--cards">
            {lines.map((l) => (
              <li key={l.item.id}>
                <span>
                  <strong>
                    {l.item.brand} {l.item.name}
                  </strong>
                  <small>{l.item.why}</small>
                </span>
                <Price value={l.price} basis={l.basis} />
              </li>
            ))}
          </Rail>
          <p className="note">{t('finish.total', { total: euros(build.total + sum), budget: euros(prefs.budget) })}</p>
        </>
      )}
    </section>
  )
}
