import { useEffect, useRef, useState } from 'react'
import type { Prefs } from '../core/model'
import { slotLabel } from '../core/wishes'
import { EXAMPLES, useRemote } from '../state/remote'
import { useWorkspace } from '../state/workspace'
import { Button } from './controls'
import { t as tr } from '../i18n'
import { useT } from '../i18n/react'

/** Demandes écrites qui n'ont pas de réglage à l'écran : on les montre pour pouvoir les retirer. */
function retained(prefs: Prefs): { label: string; clear: Partial<Prefs> }[] {
  const out: { label: string; clear: Partial<Prefs> }[] = []
  for (const [slot, list] of Object.entries(prefs.brands ?? {}) as [keyof Prefs['brands'], string[]][])
    for (const brand of list)
      out.push({ label: slot === 'all' ? brand : tr('wish.slotBrand', { slot: slotLabel(slot), brand }), clear: { brands: { ...prefs.brands, [slot]: list.filter((b) => b !== brand) } } })
  for (const brand of prefs.avoidBrands ?? []) out.push({ label: tr('wish.without', { brand }), clear: { avoidBrands: prefs.avoidBrands.filter((b) => b !== brand) } })
  if (prefs.gpuChip) out.push({ label: prefs.gpuChip, clear: { gpuChip: '' } })
  if (prefs.cooling !== 'indifferent') out.push({ label: prefs.cooling === 'liquide' ? tr('wish.liquid') : tr('wish.air'), clear: { cooling: 'indifferent' } })
  const { inches, oled, ultrawide, curved } = prefs.screen ?? {}
  if (inches) out.push({ label: tr('wish.inches', { n: inches }), clear: { screen: { ...prefs.screen, inches: undefined } } })
  if (oled) out.push({ label: tr('wish.oled'), clear: { screen: { ...prefs.screen, oled: false } } })
  if (ultrawide) out.push({ label: tr('wish.ultrawide'), clear: { screen: { ...prefs.screen, ultrawide: false } } })
  if (curved) out.push({ label: tr('wish.curved'), clear: { screen: { ...prefs.screen, curved: false } } })
  if (prefs.wireless) out.push({ label: tr('wish.wireless'), clear: { wireless: false } })
  return out
}

/** Demander avec ses mots. Claude si le serveur l'a, sinon le comprend-tout local. */
export function Assistant({ label, example }: { label: string; example: string }) {
  const ai = useRemote((s) => s.ai)
  const chat = useRemote((s) => s.chat)
  const busy = useRemote((s) => s.busy)
  const messages = useRemote((s) => s.messages)
  const ask = useRemote((s) => s.ask)
  const prefs = useWorkspace((s) => s.prefs)
  const setPrefs = useWorkspace((s) => s.setPrefs)
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const last = useRef<HTMLDivElement>(null)
  const kept = retained(prefs)
  const t = useT()
  const examples = EXAMPLES()

  useEffect(() => {
    last.current?.scrollIntoView({ block: 'nearest' })
  }, [messages.length])

  const send = () => {
    if (!text.trim()) {
      field.current?.focus()
      return
    }
    void ask(text)
    setText('')
  }

  return (
    <form
      className="ask"
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <label htmlFor="demande">{label}</label>
      {messages.length > 0 && (
        <div className="ask__log" aria-live="polite">
          {messages.slice(-4).map((m, i, list) => (
            <div key={`${messages.length}-${i}`} ref={i === list.length - 1 ? last : undefined} className={`said said--${m.role}`}>
              <span className="visually-hidden">{m.role === 'user' ? t('asst.you') : t('asst.etabli')}</span>
              {m.understood?.length ? (
                <>
                  {m.lead && <p>{m.lead}</p>}
                  <span className="visually-hidden">{t('asst.understood')}</span>
                  <ul className="ask__chips">
                    {m.understood.map((u) => (
                      <li key={u}>{u}</li>
                    ))}
                  </ul>
                  {m.missed?.length ? <p className="ask__missed">{t('asst.missed', { list: m.missed.join(', ') })}</p> : null}
                </>
              ) : (
                <p>{m.text}</p>
              )}
            </div>
          ))}
          {busy && <p className="said said--assistant said--wait">{ai ? t('asst.claudeThinking') : t('asst.aiThinking')}</p>}
        </div>
      )}
      <div className="ask__row">
        <textarea
          ref={field}
          id="demande"
          name="demande"
          rows={2}
          maxLength={600}
          placeholder={example}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              send()
            }
          }}
        />
        <Button type="submit" disabled={busy}>
          {busy ? t('asst.wait') : t('asst.ask')}
        </Button>
      </div>
      {kept.length > 0 && (
        <div className="ask__kept">
          <span className="note">{t('asst.kept')}</span>
          {kept.map((w) => (
            <button key={w.label} type="button" className="btn" onClick={() => setPrefs(w.clear)}>
              <span className="visually-hidden">{t('asst.remove')}</span>
              {w.label} ×
            </button>
          ))}
        </div>
      )}
      <p className="note">
        {ai ? t('asst.claude') : chat ? t('asst.privacy') : t('asst.hint', { example: examples[messages.length % examples.length]! })}
      </p>
    </form>
  )
}
