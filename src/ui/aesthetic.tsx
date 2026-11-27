import { STYLE_LABEL, STYLE_PREFS, startStyle } from '../core/finish'
import { STYLES, type Style } from '../core/model'
import { useWorkspace } from '../state/workspace'
import { Choice, Toggle } from './controls'
import { useT } from '../i18n/react'

/** Priorité à l'esthétique et style visé. Le style règle la couleur et les lumières, qu'on peut encore changer. */
export function AestheticChoice() {
  const aesthetic = useWorkspace((s) => s.prefs.aesthetic)
  const style = useWorkspace((s) => s.prefs.style)
  const setPrefs = useWorkspace((s) => s.setPrefs)
  const t = useT()
  const pick = (next: Style) => setPrefs({ style: next, ...STYLE_PREFS[next] })
  return (
    <div className="aesthetic">
      <div className="switches">
        <Toggle label={t('aesthetic.toggle')} hint={t('aesthetic.hint')} checked={aesthetic} onChange={(on) => setPrefs(on ? { aesthetic: true, style: startStyle(useWorkspace.getState().prefs) } : { aesthetic: false })} />
      </div>
      {aesthetic && (
        <>
          <Choice<Style> label={t('aesthetic.style')} value={style} onChange={pick} options={STYLES.map((s) => ({ value: s, label: STYLE_LABEL[s] }))} />
          <p className="note">{t(style === 'sobre' ? 'aesthetic.noteSober' : 'aesthetic.note')}</p>
        </>
      )}
    </div>
  )
}
