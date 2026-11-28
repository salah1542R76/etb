import { useAiPick } from './aipick'
import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { euros } from '../core/money'
import { STEPS, type Step } from '../core/share'
import { useAssembly } from '../state/assembly'
import { useComfort, type RoomStyle, type Theme } from '../state/comfort'
import { useRemote } from '../state/remote'
import { play } from '../state/sound'
import { useWallet } from '../state/wallet'
import { useWorkspace, watchWorkspace, type Glow } from '../state/workspace'
import { AssemblyPanel } from './assembly'
import { Choice, Toggle } from './controls'
import { Explore, SceneTools } from './explore'
import { Glyph } from './glyphs'
import { Needs } from './needs'
import { PcStep } from './pcstep'
import { Purchase } from './purchase'
import { SetupStep } from './setupstep'
import { CreditsButton, CreditsPanel } from './wallet'
import { soundscape } from './soundscape'
import { PORTRAIT_PHONE, follow, releaseSpeed, settle, sheetStops, sheetTakes } from './sheet'
import { SimDriver } from '../scene/simhost'
import { InstallRow } from '../pwa-ui'
import { setLang, t as tr, type Key, type Lang } from '../i18n'
import { useLang, useT } from '../i18n/react'

/** La 3D pèse lourd : le reste s'affiche sans l'attendre. */
const Stage = lazy(() => import('../scene/stage'))

if (import.meta.env.DEV) Object.assign(window, { etabli: useWorkspace, distant: useRemote, confort: useComfort })

const NAMES: Record<Step, Key> = { besoin: 'step.besoin', pc: 'step.pc', setup: 'step.setup', '3d': 'step.3d', achat: 'step.achat' }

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
  if (!returnHandled && RETURNED.result === 'annule') window.dispatchEvent(new CustomEvent('etabli:note', { detail: tr('shell.paymentCancelled') }))
  returnHandled = true
  await retryPending()
}

/** Confirme l'achat gardé en mémoire, s'il y en a un. Réessayé au retour sur l'onglet tant que le serveur n'a pas répondu. */
async function retryPending() {
  const session = remembered()
  if (SESSION.test(session) && (await useWallet.getState().confirm(session))) remember(null)
}

export function Shell() {
  // Abonné à la langue : tout l'arbre se redessine quand elle change.
  const t = useT()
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
  const assembling = useAssembly((s) => s.active)
  const [toast, setToast] = useState('')
  const closeSettings = useCallback(() => setSettings(false), [])
  useAiPick()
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
    for (const m of document.querySelectorAll('meta[name="theme-color"]')) m.setAttribute('content', dark ? '#16181d' : '#eef0f4')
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
    <div className="shell" data-step={step} data-assembly={assembling || undefined}>
      <section className="stage" aria-label={t('shell.stage')}>
        <Shield onFail={() => setReady(true)}>
          <Suspense fallback={null}>
            <Stage onReady={() => setReady(true)} />
          </Suspense>
        </Shield>
        {!ready && <p className="stage-note">{t('shell.loading')}</p>}
      </section>

      <SimDriver />
      <header className="top">
        <div className="bar glass">
          <a className="mark" href="/" aria-label={t('shell.home', { total: euros(total) })} onClick={(e) => (e.preventDefault(), setStep('besoin'))}>
            Établi<span>{euros(total)}</span>
          </a>
        </div>
        <SceneTools />
        <div className="bar glass">
          <button type="button" className="icon icon--undo" aria-label={t('shell.undo')} title={t('shell.undo')} aria-disabled={!canUndo} data-sound="close" onClick={() => canUndo && undo()}>
            <Glyph name="undo" />
          </button>
          <button type="button" className="icon icon--redo" aria-label={t('shell.redo')} title={t('shell.redo')} aria-disabled={!canRedo} data-sound="open" onClick={() => canRedo && redo()}>
            <Glyph name="redo" />
          </button>
          <CreditsButton />
          <button
            type="button"
            className="icon icon--sound"
            aria-label={t('shell.sound')}
            title={sound ? t('shell.mute') : t('shell.unmute')}
            aria-pressed={sound}
            onClick={() => {
              set({ sound: !sound })
              if (!sound) play('on')
            }}
          >
            <Glyph name={sound ? 'sound' : 'mute'} />
          </button>
          <button type="button" className="icon icon--theme" aria-label={dark ? t('shell.toLight') : t('shell.toDark')} title={dark ? t('shell.toLight') : t('shell.toDark')} data-sound={dark ? 'on' : 'off'} onClick={() => set({ theme: dark ? 'clair' : 'sombre' })}>
            <Glyph name={dark ? 'sun' : 'moon'} />
          </button>
          <button type="button" className="icon" aria-label={t('shell.settings')} title={t('shell.settings')} aria-haspopup="dialog" aria-expanded={settings} data-settings onClick={() => (useWallet.getState().open(false), setSettings(!settings))}>
            <Glyph name="gear" />
          </button>
        </div>
      </header>
      {settings && <Settings onClose={closeSettings} />}
      {walletOpen && <CreditsPanel />}

      <Panel fit={step === '3d' || assembling} name={assembling ? t('shell.assembly') : t(NAMES[step])}>
        <div ref={scroll} className="panel__scroll">
          {/* Montage en 3D : un mode à part, avec ses propres commandes, à la place de l'étape. */}
          {assembling && <AssemblyPanel />}
          {!assembling && step === 'besoin' && <Needs />}
          {!assembling && step === 'pc' && <PcStep />}
          {!assembling && step === 'setup' && <SetupStep />}
          {!assembling && step === '3d' && <Explore />}
          {!assembling && step === 'achat' && <Purchase />}
          {/* Obligatoire tant qu'on vend (L221-21) : accessible depuis chaque étape. */}
          {withdraw && (
            <p className="note">
              <a href="/retractation.html">{t('shell.withdraw')}</a>
            </p>
          )}
        </div>
      </Panel>

      <nav className="dock glass" aria-label={t('shell.steps')}>
        <span className="dock__pill" style={{ transform: `translateX(${STEPS.indexOf(step) * 100}%)` }} />
        {STEPS.map((s) => (
          <button key={s} type="button" data-sound="select" aria-current={s === step ? 'step' : undefined} onClick={() => setStep(s)}>
            <Glyph name={s} />
            {t(NAMES[s])}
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
  // Arrêts en px, seulement sur téléphone debout ; ailleurs le panneau ne bouge pas.
  const [stops, setStops] = useState<number[]>()
  const [at, setAt] = useState(1)
  const index = stops ? Math.min(at, stops.length - 1) : 0
  const shown = stops?.[index]
  const live = useRef({ stops, index })
  live.current = { stops, index }
  const dropped = useRef(0)
  const setInsets = useWorkspace((s) => s.setInsets)

  // Rotation, barre d'adresse qui se replie : les arrêts suivent la hauteur de l'écran.
  useEffect(() => {
    const read = () => {
      const next = window.matchMedia(PORTRAIT_PHONE).matches ? sheetStops(window.innerHeight, ref.current!.offsetHeight, fit) : undefined
      setStops((now) => (String(now) === String(next) ? now : next))
    }
    read()
    window.addEventListener('resize', read)
    return () => window.removeEventListener('resize', read)
  }, [fit])

  // Chaque étape repart du milieu.
  useEffect(() => setAt(1), [name])

  // La scène se décale pour rester visible à côté du panneau. Sur téléphone, d'après l'arrêt visé et pas le doigt : la caméra bouge une fois par lâcher.
  useEffect(() => {
    const panel = ref.current!
    const measure = () => {
      if (shown === undefined) return setInsets({ left: panel.getBoundingClientRect().right + 16, bottom: 0 })
      const top = panel.offsetTop + panel.offsetHeight - shown
      setInsets({ left: 0, bottom: Math.min(window.innerHeight * 0.62, window.innerHeight - top) })
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(panel)
    window.addEventListener('resize', measure)
    return () => {
      watch.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [setInsets, shown])

  const go = (i: number) => {
    setAt(i)
    play('tick')
  }

  // Le doigt déplace le tiroir par transform (pas de mise en page à chaque image) ; la hauteur utile ne change qu'au lâcher.
  useEffect(() => {
    const panel = ref.current!
    let drag: { x: number; y: number; h: number; now: number; own: boolean | undefined; grab: boolean; trail: [number, number][] } | undefined
    const begin = (x: number, y: number, target: Element) => {
      const { stops, index } = live.current
      drag = undefined
      if (!stops || target.closest('input, textarea, select, [contenteditable]')) return
      drag = { x, y, h: stops[index]!, now: stops[index]!, own: undefined, grab: !!target.closest('.grab'), trail: [[y, performance.now()]] }
    }
    // Vrai tant que le tiroir tient le geste : l'appelant bloque alors le défilement natif.
    const move = (x: number, y: number, target: Element, cancelable = true) => {
      const stops = live.current.stops
      if (!drag || !stops || drag.own === false) return false
      if (drag.own === undefined) {
        const dx = x - drag.x
        const dy = y - drag.y
        if (Math.abs(dx) + Math.abs(dy) < 4) return false
        let atTop = true
        for (let el: Element | null = target; el && el !== panel; el = el.parentElement) if (el.scrollTop > 0) atTop = false
        // Déjà parti en défilement natif (plus annulable) : on laisse la liste.
        drag.own = cancelable && (drag.grab || sheetTakes(dx, dy, atTop, live.current.index === stops.length - 1))
        if (!drag.own) return false
        panel.style.transition = 'none'
      }
      drag.now = follow(stops, drag.h + drag.y - y)
      panel.style.transform = `translateY(${panel.offsetHeight - drag.now}px)`
      const t = performance.now()
      drag.trail = [...drag.trail.filter(([, at]) => t - at < 100), [y, t]]
      return true
    }
    const end = () => {
      const stops = live.current.stops
      const was = drag
      drag = undefined
      if (!was?.own || !stops) return false
      // Rendu au CSS : l'animation part d'où est le doigt.
      panel.style.transition = ''
      panel.style.transform = ''
      dropped.current = performance.now()
      go(settle(stops, was.now, releaseSpeed(was.trail, performance.now())))
      return true
    }

    const touchStart = (e: TouchEvent) => {
      const t = e.touches[0]
      if (e.touches.length === 1 && t) begin(t.clientX, t.clientY, e.target as Element)
      // Deuxième doigt : on pose le tiroir proprement, sinon le transform en ligne reste et le fige.
      else end()
    }
    const touchMove = (e: TouchEvent) => {
      const t = e.touches[0]
      if (t && move(t.clientX, t.clientY, e.target as Element, e.cancelable) && e.cancelable) e.preventDefault()
    }
    // Après un glissé, pas de clic sur ce qui était sous le doigt.
    const touchEnd = (e: TouchEvent) => {
      if (end() && e.cancelable) e.preventDefault()
    }
    // Souris et stylet : seulement par la poignée, le contenu reste sélectionnable.
    const pointerDown = (e: globalThis.PointerEvent) => {
      const target = e.target as Element
      if (e.pointerType === 'touch' || !target.closest('.grab')) return
      begin(e.clientX, e.clientY, target)
      target.setPointerCapture(e.pointerId)
    }
    const pointerMove = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== 'touch') move(e.clientX, e.clientY, e.target as Element)
    }
    const pointerUp = (e: globalThis.PointerEvent) => {
      if (e.pointerType !== 'touch') end()
    }

    const on: [string, EventListener, AddEventListenerOptions][] = [
      ['touchstart', touchStart as EventListener, { passive: true }],
      ['touchmove', touchMove as EventListener, { passive: false }],
      ['touchend', touchEnd as EventListener, { passive: false }],
      ['touchcancel', end, { passive: true }],
      ['pointerdown', pointerDown as EventListener, {}],
      ['pointermove', pointerMove as EventListener, {}],
      ['pointerup', pointerUp as EventListener, {}],
      ['pointercancel', pointerUp as EventListener, {}],
    ]
    for (const [type, fn, opts] of on) panel.addEventListener(type, fn, opts)
    return () => {
      for (const [type, fn] of on) panel.removeEventListener(type, fn)
    }
  }, [])

  const last = stops ? stops.length - 1 : 0
  const state = tr(index === 0 ? 'panel.folded' : index === last ? 'panel.full' : 'panel.half')
  return (
    <section ref={ref} className={`panel glass${fit ? ' panel--fit' : ''}`} style={shown ? ({ '--sheet': `${shown}px` } as CSSProperties) : undefined} aria-label={name}>
      <button
        type="button"
        className="grab"
        aria-label={tr('panel.grab', { state })}
        aria-expanded={index === last}
        aria-keyshortcuts="ArrowUp ArrowDown Home End"
        // Un glissé à la souris finit par un clic : on ne le compte pas comme une touche.
        onClick={() => performance.now() - dropped.current > 400 && go((index + 1) % (last + 1))}
        onKeyDown={(e) => {
          const to = ({ ArrowUp: index + 1, ArrowDown: index - 1, Home: 0, End: last } as Record<string, number>)[e.key]
          if (to === undefined) return
          e.preventDefault()
          go(Math.max(0, Math.min(last, to)))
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
  const t = useT()
  const current = useLang()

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
    <div ref={box} className="pop glass" role="dialog" aria-label={t('shell.settings')} tabIndex={-1}>
      {/* Les noms des langues restent dans leur propre langue, pour qu'on retrouve la sienne. */}
      <Choice<Lang> label={t('settings.language')} value={current} onChange={setLang} options={[{ value: 'fr', label: 'Français' }, { value: 'en', label: 'English' }]} />
      <Choice<Theme> label={t('settings.theme')} value={theme} onChange={(v) => set({ theme: v })} options={[{ value: 'auto', label: t('settings.auto') }, { value: 'clair', label: t('settings.light') }, { value: 'sombre', label: t('settings.dark') }]} />
      <Choice<RoomStyle> label={t('settings.walls')} value={room} onChange={(r) => set({ room: r })} options={[{ value: 'clair', label: t('settings.wallsLight') }, { value: 'foret', label: t('settings.forest') }, { value: 'minuit', label: t('settings.midnight') }]} />
      <Choice<Glow> label={t('settings.glow')} value={glow} onChange={(g) => setView({ glow: g })} options={[{ value: 'ivoire', label: t('settings.ivory') }, { value: 'glacier', label: t('settings.glacier') }, { value: 'rose', label: t('settings.pink') }, { value: 'arc', label: t('settings.arc') }]} />
      <div className="switches">
        <Toggle label={t('settings.night')} checked={night} onChange={(n) => setView({ night: n })} />
        <Toggle label={t('shell.sound')} checked={sound} onChange={(s) => set({ sound: s })} />
      </div>
      <InstallRow />
      <button type="button" className="btn" data-sound="close" onClick={restart}>
        {t('settings.restart')}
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
    return this.state.failed ? <p className="stage-note">{tr('shell.stageFailed')}</p> : this.props.children
  }
}
