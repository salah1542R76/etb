import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { euros } from '../core/money'
import { STEPS, type Step } from '../core/share'
import { useComfort, type RoomStyle, type Theme } from '../state/comfort'
import { useRemote } from '../state/remote'
import { play } from '../state/sound'
import { useWallet } from '../state/wallet'
import { useWorkspace, watchWorkspace, type Glow } from '../state/workspace'
import { Choice, Toggle } from './controls'
import { Explore, SceneTools } from './explore'
import { Glyph } from './glyphs'
import { Needs } from './needs'
import { PcStep } from './pcstep'
import { Purchase } from './purchase'
import { SetupStep } from './setupstep'
import { CreditsButton, CreditsPanel } from './wallet'
import { soundscape } from './soundscape'
import { SimDriver } from '../scene/simhost'

/** La 3D pèse lourd : le reste s'affiche sans l'attendre. */
const Stage = lazy(() => import('../scene/stage'))

if (import.meta.env.DEV) Object.assign(window, { etabli: useWorkspace, distant: useRemote, confort: useComfort })

const NAMES: Record<Step, string> = { besoin: 'Besoin', pc: 'PC', setup: 'Setup', '3d': 'Visite', achat: 'Achat' }
const NARROW = '(max-width: 48rem)'

/** Ce que Stripe a mis dans l'adresse en ramenant la personne sur le site. Lu avant que l'adresse soit réécrite. */
const BACK = new URLSearchParams(window.location.search)
const RETURNED = { result: BACK.get('achat'), session: BACK.get('session_id') ?? '' }
let returnHandled = false

const SESSION = /^cs_(test|live)_[A-Za-z0-9]+$/
const PENDING = 'etabli.achat'
const remember = (id: string | null) => {
  try {
    if (id) localStorage.setItem(PENDING, id)
    else localStorage.removeItem(PENDING)
  } catch {
    // Stockage refusé : le webhook de Stripe crédite quand même.
  }
}
const remembered = () => {
  try {
    return localStorage.getItem(PENDING) ?? ''
  } catch {
    return ''
  }
}

/**
 * Charge le portefeuille, puis traite le retour de la page de paiement une seule fois.
 * L'achat est gardé jusqu'à ce que le serveur ait répondu : si la confirmation échoue (réseau, plafond), on réessaie au prochain chargement.
 */
async function openWallet() {
  // L'adresse est réécrite dès le démarrage : l'achat est noté avant tout, même si le chargement échoue ensuite.
  if (!returnHandled && RETURNED.result === 'ok' && SESSION.test(RETURNED.session)) remember(RETURNED.session)
  await useWallet.getState().load()
  if (!useWallet.getState().paywall) return
  if (!returnHandled && RETURNED.result === 'annule') window.dispatchEvent(new CustomEvent('etabli:note', { detail: 'Paiement annulé, rien n’a été débité.' }))
  returnHandled = true
  await retryPending()
}

/** Confirme l'achat gardé en mémoire, s'il y en a un. Réessayé au retour sur l'onglet tant que le serveur n'a pas répondu. */
async function retryPending() {
  const session = remembered()
  if (SESSION.test(session) && (await useWallet.getState().confirm(session))) remember(null)
}

export function Shell() {
  const step = useWorkspace((s) => s.step)
  const setStep = useWorkspace((s) => s.setStep)
  const total = useWorkspace((s) => s.build.total + s.gear.total)
  const canUndo = useWorkspace((s) => s.past.length > 0)
  const canRedo = useWorkspace((s) => s.future.length > 0)
  const undo = useWorkspace((s) => s.undo)
  const redo = useWorkspace((s) => s.redo)
  const dark = useComfort((s) => s.dark)
  const sound = useComfort((s) => s.sound)
  const set = useComfort((s) => s.set)
  const [ready, setReady] = useState(false)
  const [settings, setSettings] = useState(false)
  const walletOpen = useWallet((s) => s.panel)
  const withdraw = useWallet((s) => s.withdraw)
  const [toast, setToast] = useState('')
  const closeSettings = useCallback(() => setSettings(false), [])
  const first = useRef(true)
  const scroll = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void useRemote.getState().check()
    void openWallet()
    const offs = [watchWorkspace(), soundscape()]
    const keys = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'z' || (e.target as Element).closest('input, textarea')) return
      e.preventDefault()
      const s = useWorkspace.getState()
      if (e.shiftKey) s.redo()
      else s.undo()
    }
    const note = (e: Event) => setToast((e as CustomEvent<string>).detail)
    // Revenu d'un onglet de paiement : le solde a pu changer pendant qu'on était ailleurs.
    const back = () => {
      if (document.visibilityState === 'visible' && useWallet.getState().paywall) void useWallet.getState().load().then(retryPending)
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('etabli:note', note)
    document.addEventListener('visibilitychange', back)
    return () => {
      for (const off of offs) off()
      window.removeEventListener('keydown', keys)
      window.removeEventListener('etabli:note', note)
      document.removeEventListener('visibilitychange', back)
    }
  }, [])

  useEffect(() => {
    if (walletOpen) setSettings(false)
  }, [walletOpen])

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#16181d' : '#eef0f4')
    useWorkspace.getState().setView({ night: dark })
  }, [dark])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2200)
    return () => clearTimeout(t)
  }, [toast])

  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 })
    if (first.current) first.current = false
    else document.querySelector<HTMLElement>('.panel h1')?.focus({ preventScroll: true })
  }, [step])

  return (
    <div className="shell" data-step={step}>
      <section className="stage" aria-label="Vue 3D">
        <Shield onFail={() => setReady(true)}>
          <Suspense fallback={null}>
            <Stage onReady={() => setReady(true)} />
          </Suspense>
        </Shield>
        {!ready && <p className="stage-note">La pièce se met en place…</p>}
      </section>

      <SimDriver />
      <header className="top">
        <div className="bar glass">
          <a className="mark" href="/" aria-label={`Établi, accueil, total ${euros(total)}`} onClick={(e) => (e.preventDefault(), setStep('besoin'))}>
            Établi<span>{euros(total)}</span>
          </a>
        </div>
        <SceneTools />
        <div className="bar glass">
          <button type="button" className="icon" aria-label="Annuler" title="Annuler" aria-disabled={!canUndo} data-sound="close" onClick={() => canUndo && undo()}>
            <Glyph name="undo" />
          </button>
          <button type="button" className="icon" aria-label="Rétablir" title="Rétablir" aria-disabled={!canRedo} data-sound="open" onClick={() => canRedo && redo()}>
            <Glyph name="redo" />
          </button>
          <CreditsButton />
          <button
            type="button"
            className="icon icon--sound"
            aria-label="Sons"
            title={sound ? 'Couper les sons' : 'Remettre les sons'}
            aria-pressed={sound}
            onClick={() => {
              set({ sound: !sound })
              if (!sound) play('on')
            }}
          >
            <Glyph name={sound ? 'sound' : 'mute'} />
          </button>
          <button type="button" className="icon icon--theme" aria-label={dark ? 'Passer en clair' : 'Passer en sombre'} title={dark ? 'Passer en clair' : 'Passer en sombre'} data-sound={dark ? 'on' : 'off'} onClick={() => set({ theme: dark ? 'clair' : 'sombre' })}>
            <Glyph name={dark ? 'sun' : 'moon'} />
          </button>
          <button type="button" className="icon" aria-label="Réglages" title="Réglages" aria-haspopup="dialog" aria-expanded={settings} data-settings onClick={() => (useWallet.getState().open(false), setSettings(!settings))}>
            <Glyph name="gear" />
          </button>
        </div>
      </header>
      {settings && <Settings onClose={closeSettings} />}
      {walletOpen && <CreditsPanel />}

      <Panel fit={step === '3d'} name={NAMES[step]}>
        <div ref={scroll} className="panel__scroll">
          {step === 'besoin' && <Needs />}
          {step === 'pc' && <PcStep />}
          {step === 'setup' && <SetupStep />}
          {step === '3d' && <Explore />}
          {step === 'achat' && <Purchase />}
          {/* Obligatoire tant qu'on vend (L221-21) : accessible depuis chaque étape. */}
          {withdraw && (
            <p className="note">
              <a href="/retractation.html">Renoncer au contrat ici</a>
            </p>
          )}
        </div>
      </Panel>

      <nav className="dock glass" aria-label="Étapes">
        <span className="dock__pill" style={{ transform: `translateX(${STEPS.indexOf(step) * 100}%)` }} />
        {STEPS.map((s) => (
          <button key={s} type="button" data-sound="select" aria-current={s === step ? 'step' : undefined} onClick={() => setStep(s)}>
            <Glyph name={s} />
            {NAMES[s]}
          </button>
        ))}
      </nav>
      <p className="toast glass" role="status" hidden={!toast}>
        {toast}
      </p>
    </div>
  )
}

/** Panneau flottant sur ordinateur, tiroir qu'on tire sur téléphone. */
function Panel({ fit, name, children }: { fit: boolean; name: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const [height, setHeight] = useState<number>()
  const start = useRef<{ y: number; h: number } | undefined>(undefined)
  const setInsets = useWorkspace((s) => s.setInsets)

  // La scène se décale pour rester visible à côté du panneau.
  useEffect(() => {
    const measure = () => {
      const box = ref.current?.getBoundingClientRect()
      if (!box) return
      const narrow = window.matchMedia(NARROW).matches
      setInsets(narrow ? { left: 0, bottom: Math.min(window.innerHeight * 0.62, window.innerHeight - box.top) } : { left: box.right + 16, bottom: 0 })
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(ref.current!)
    window.addEventListener('resize', measure)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [setInsets, fit])

  useEffect(() => setHeight(undefined), [fit])

  const move = (e: PointerEvent) => {
    if (!start.current) return
    setHeight(Math.min(window.innerHeight * 0.9, Math.max(128, start.current.h + start.current.y - e.clientY)))
  }
  const cycle = () => {
    const stops = [0.2, 0.56, 0.9]
    const now = ref.current!.getBoundingClientRect().height / window.innerHeight
    const at = stops.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a))
    return { stops, at }
  }
  const end = (e: PointerEvent) => {
    if (!start.current) return
    const moved = Math.abs(start.current.y - e.clientY)
    const { stops, at } = cycle()
    start.current = undefined
    if (moved < 6) setHeight(stops[(stops.indexOf(at) + 1) % stops.length]! * window.innerHeight)
    else setHeight(at * window.innerHeight)
    play('tick')
  }

  return (
    <section ref={ref} className={`panel glass${fit ? ' panel--fit' : ''}`} style={height ? ({ '--sheet': `${height}px` } as CSSProperties) : undefined} aria-label={name}>
      <button
        type="button"
        className="grab"
        aria-label="Agrandir ou réduire le panneau"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          start.current = { y: e.clientY, h: ref.current!.getBoundingClientRect().height }
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          const { stops, at } = cycle()
          setHeight(stops[(stops.indexOf(at) + 1) % stops.length]! * window.innerHeight)
        }}
      />
      {children}
    </section>
  )
}

function Settings({ onClose }: { onClose: () => void }) {
  const { theme, sound, room, set } = useComfort()
  const glow = useWorkspace((s) => s.glow)
  const night = useWorkspace((s) => s.night)
  const setView = useWorkspace((s) => s.setView)
  const restart = useWorkspace((s) => s.restart)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const opener = document.querySelector<HTMLElement>('[data-settings]')
    box.current?.focus()
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node) && !(e.target as Element).closest('[data-settings]')) onClose()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      onClose()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
      if (document.activeElement === document.body) opener?.focus()
    }
  }, [onClose])

  return (
    <div ref={box} className="pop glass" role="dialog" aria-label="Réglages" tabIndex={-1}>
      <Choice<Theme> label="Apparence" value={theme} onChange={(t) => set({ theme: t })} options={[{ value: 'auto', label: 'Auto' }, { value: 'clair', label: 'Clair' }, { value: 'sombre', label: 'Sombre' }]} />
      <Choice<RoomStyle> label="Murs de la pièce" value={room} onChange={(r) => set({ room: r })} options={[{ value: 'clair', label: 'Clairs' }, { value: 'foret', label: 'Forêt' }, { value: 'minuit', label: 'Minuit' }]} />
      <Choice<Glow> label="Lumières du PC" value={glow} onChange={(g) => setView({ glow: g })} options={[{ value: 'ivoire', label: 'Ivoire' }, { value: 'glacier', label: 'Glacier' }, { value: 'rose', label: 'Rose' }, { value: 'arc', label: 'Arc' }]} />
      <div className="switches">
        <Toggle label="Nuit dans la pièce" checked={night} onChange={(n) => setView({ night: n })} />
        <Toggle label="Sons" checked={sound} onChange={(s) => set({ sound: s })} />
      </div>
      <button type="button" className="btn" data-sound="close" onClick={restart}>
        Tout recommencer
      </button>
    </div>
  )
}

/** Si la 3D ne se charge pas, le reste du site continue. */
class Shield extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  override componentDidCatch(error: unknown) {
    console.error('[3D]', error)
    this.props.onFail()
  }
  override render() {
    return this.state.failed ? <p className="stage-note">La vue 3D n’a pas pu se charger. Recharge la page pour réessayer, le reste du site marche.</p> : this.props.children
  }
}
