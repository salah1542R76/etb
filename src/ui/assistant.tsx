import { useEffect, useRef, useState } from 'react'
import { useRemote } from '../state/remote'
import { Button } from './controls'

/** Demander avec ses mots. Claude si le serveur l'a, sinon les mots simples. */
export function Assistant({ label, example }: { label: string; example: string }) {
  const ai = useRemote((s) => s.ai)
  const busy = useRemote((s) => s.busy)
  const messages = useRemote((s) => s.messages)
  const ask = useRemote((s) => s.ask)
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const last = useRef<HTMLParagraphElement>(null)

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
            <p key={`${messages.length}-${i}`} ref={i === list.length - 1 ? last : undefined} className={`said said--${m.role}`}>
              <span className="visually-hidden">{m.role === 'user' ? 'Toi : ' : 'Établi : '}</span>
              {m.text}
            </p>
          ))}
          {busy && <p className="said said--assistant said--wait">Claude réfléchit…</p>}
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
          {busy ? 'Un instant' : 'Demander'}
        </Button>
      </div>
      <p className="note">{ai ? 'Claude ajuste la config pour toi.' : 'Écris simplement : couleur, marque, budget, magasins.'}</p>
    </form>
  )
}
