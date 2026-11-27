import { useEffect, useId, useState, type ReactNode } from 'react'
import type { Item, Kind, Store } from '../core/model'
import { euros } from '../core/money'
import { STORE_INFO } from '../core/stores'
import type { SoundName } from '../state/sound'
import { useWorkspace } from '../state/workspace'
import { useT } from '../i18n/react'

interface Option<T> {
  value: T
  label: string
  hint?: string
}

/** Un choix parmi plusieurs : segments quand c'est court, pastilles sinon. */
export function Choice<T extends string | number>({ label, options, value, onChange }: { label: string; options: Option<T>[]; value: T; onChange: (value: T) => void }) {
  const name = useId()
  const at = Math.max(0, options.findIndex((o) => o.value === value))
  const seg = options.length <= 4
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className={seg ? 'seg' : 'chips'} style={seg ? ({ '--n': options.length, '--at': at } as React.CSSProperties) : undefined}>
        {seg && <span className="seg__thumb" aria-hidden="true" />}
        {options.map((o) => (
          <label key={String(o.value)}>
            <input type="radio" name={name} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>
              {o.label}
              {o.hint && <small>{o.hint}</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch__text">
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <span className="switch__track" aria-hidden="true" />
    </label>
  )
}

/** Curseur et champ : on glisse pour explorer, on tape pour être exact. */
export function Money({ label, value, min, max, step = 50, onChange, big }: { label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void; big?: boolean }) {
  const id = useId()
  const t = useT()
  const [draft, setDraft] = useState(String(value))
  useEffect(() => setDraft(String(value)), [value])
  const commit = () => {
    const n = Math.round(Number(draft.replace(',', '.')))
    if (n === value) setDraft(String(value))
    else if (Number.isFinite(n) && n >= min) onChange(Math.min(n, 20000))
    else setDraft(String(value))
  }
  const fill = `${Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))}%`
  return (
    <div className={big ? 'money money--big' : 'money'}>
      <label htmlFor={id}>{label}</label>
      <span className="money__value">
        <input
          id={id}
          name={id}
          inputMode="numeric"
          autoComplete="off"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
        <span aria-hidden="true">€</span>
      </span>
      <input type="range" aria-label={t('controls.slider', { label })} min={min} max={max} step={step} value={Math.min(value, max)} style={{ '--fill': fill } as React.CSSProperties} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  )
}

export function Button({ children, onClick, kind = 'plain', disabled, type = 'button', pressed, sound }: { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'plain' | 'quiet'; disabled?: boolean; type?: 'button' | 'submit'; pressed?: boolean; sound?: SoundName }) {
  return (
    <button type={type} className={`btn btn--${kind}`} onClick={onClick} disabled={disabled} aria-pressed={pressed} data-sound={sound ?? (kind === 'primary' ? 'select' : undefined)}>
      {children}
    </button>
  )
}

/** Magasin et état, en clair. */
export const StoreName = ({ store }: { store: Store }) => (
  <span className="store">
    {STORE_INFO[store].label}, {STORE_INFO[store].kind.toLowerCase()}
  </span>
)

/** Magasin d'un article, modifiable quand plusieurs le vendent. */
export function StorePick({ item, store }: { item: Item & { kind?: Kind }; store: Store }) {
  const stores = useWorkspace((s) => s.prefs.stores)
  const setStore = useWorkspace((s) => s.setStore)
  const t = useT()
  const sold = stores.filter((s) => item.offers[s])
  if (sold.length < 2) return null
  return (
    <label className="store store--pick">
      <span>{t('controls.buyAt')}</span>
      <select value={store} onChange={(e) => setStore(item.id, e.target.value as Store)}>
        {sold.map((s) => (
          <option key={s} value={s}>
            {STORE_INFO[s].label}, {STORE_INFO[s].kind.toLowerCase()}, {euros(item.offers[s]!.price)}
          </option>
        ))}
      </select>
    </label>
  )
}

export function Price({ value, basis }: { value: number; basis: 'releve' | 'estime' }) {
  const t = useT()
  if (value === 0) return <span className="price">{t('price.included')}</span>
  return (
    <span className="price">
      {euros(value)}
      <small>{basis === 'releve' ? t('price.seen') : t('price.estimate')}</small>
    </span>
  )
}

export function Meter({ total, budget, missing }: { total: number; budget: number; missing: number }) {
  const t = useT()
  const over = missing > 0
  const share = Math.min(1, budget > 0 ? total / budget : 1)
  return (
    <div className="meter" data-over={over || undefined}>
      <span className="meter__track">
        <span style={{ transform: `scaleX(${share})` }} />
      </span>
      <span>{over ? t('meter.over', { over: euros(missing), budget: euros(budget) }) : t('meter.left', { left: euros(budget - total), budget: euros(budget) })}</span>
    </div>
  )
}
