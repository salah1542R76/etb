import { pickFinish } from '../core/finish'
import { euros } from '../core/money'
import { useWorkspace } from '../state/workspace'
import { Price } from './controls'

/** Rallonges gainées et ventilateurs lumineux, payés sur ce qui reste du budget du PC. Seulement en esthétique prioritaire. */
export function FinishList() {
  const prefs = useWorkspace((s) => s.prefs)
  const build = useWorkspace((s) => s.build)
  if (!prefs.aesthetic) return null
  const lines = pickFinish(build.parts, prefs, prefs.budget - build.total)
  const sum = lines.reduce((n, l) => n + l.price, 0)
  return (
    <section className="group finish" aria-labelledby="finish-title">
      <h2 id="finish-title">Finitions pour le look</h2>
      {lines.length === 0 ? (
        <p className="note">Rien de plus dans ce budget : les pièces passent avant les finitions.</p>
      ) : (
        <>
          <ul className="finish__list">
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
          </ul>
          <p className="note">
            Avec les finitions : {euros(build.total + sum)} sur ton budget de {euros(prefs.budget)}. Prix neufs estimés, à vérifier chez le marchand.
          </p>
        </>
      )}
    </section>
  )
}
