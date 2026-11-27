import { STYLE_LABEL, STYLE_PREFS, startStyle } from '../core/finish'
import { STYLES, type Style } from '../core/model'
import { useWorkspace } from '../state/workspace'
import { Choice, Toggle } from './controls'

/** Priorité à l'esthétique et style visé. Le style règle la couleur et les lumières, qu'on peut encore changer. */
export function AestheticChoice() {
  const aesthetic = useWorkspace((s) => s.prefs.aesthetic)
  const style = useWorkspace((s) => s.prefs.style)
  const setPrefs = useWorkspace((s) => s.setPrefs)
  const pick = (next: Style) => setPrefs({ style: next, ...STYLE_PREFS[next] })
  return (
    <div className="aesthetic">
      <div className="switches">
        <Toggle label="Priorité à l’esthétique" hint="Les pièces sont choisies aussi pour leur look, sans dépasser le budget" checked={aesthetic} onChange={(on) => setPrefs(on ? { aesthetic: true, style: startStyle(useWorkspace.getState().prefs) } : { aesthetic: false })} />
      </div>
      {aesthetic && (
        <>
          <Choice<Style> label="Style" value={style} onChange={pick} options={STYLES.map((s) => ({ value: s, label: STYLE_LABEL[s] }))} />
          <p className="note">
            Le style règle la couleur et les lumières. Établi préfère alors les vitres, les câbles cachés, les pièces assorties et garde de quoi payer des rallonges gainées
            {style === 'sobre' ? '' : ' et, si le style le veut, des ventilateurs lumineux'}.
          </p>
        </>
      )}
    </div>
  )
}
