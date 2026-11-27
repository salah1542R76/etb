import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { PACKS, SECTION_PRICE, creditsText, euroCents, price, type Section } from '../core/credits'
import { REFERRAL, type ReferralState } from '../core/referral'
import { useAccess } from '../state/access'
import { play } from '../state/sound'
import { useWallet } from '../state/wallet'
import { stateQuery } from '../state/workspace'
import { Button } from './controls'
import { Glyph } from './glyphs'
import { locale, num, t as tr, type Key } from '../i18n'
import { useT } from '../i18n/react'

const setups = (credits: number) => tr('wallet.setups', { n: credits / 1000 })

/** Le solde, dans la barre du haut. Absent quand le site ne fait pas payer. */
export function CreditsButton() {
  const paywall = useWallet((s) => s.paywall && s.ready)
  const credits = useWallet((s) => s.credits)
  const panel = useWallet((s) => s.panel)
  const open = useWallet((s) => s.open)
  const login = useWallet((s) => s.login)
  const email = useWallet((s) => s.email)
  const admin = useWallet((s) => s.admin)
  const t = useT()
  if (!paywall) return null
  return (
    <>
      {login && !email && (
        <button type="button" className="icon icon--credits icon--login" aria-haspopup="dialog" aria-expanded={panel} data-wallet data-sound="open" onClick={() => open(!panel)}>
          {t('wallet.login')}
        </button>
      )}
      <button type="button" className="icon icon--credits" aria-label={admin ? t('wallet.unlimited') : t('wallet.mine', { n: num(credits) })} title={t('wallet.title')} aria-haspopup="dialog" aria-expanded={panel} data-wallet data-sound="open" onClick={() => open(!panel)}>
        <Glyph name="coin" />
        <span>{admin ? '∞' : num(credits)}</span>
      </button>
    </>
  )
}

/** Se connecter par un code reçu par e-mail, pour retrouver ses crédits sur tous ses appareils. */
function Account() {
  const login = useWallet((s) => s.login)
  const email = useWallet((s) => s.email)
  const admin = useWallet((s) => s.admin)
  const busy = useWallet((s) => s.busy)
  const requestCode = useWallet((s) => s.requestCode)
  const verifyCode = useWallet((s) => s.verifyCode)
  const logout = useWallet((s) => s.logout)
  const [address, setAddress] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState<'email' | 'code'>('email')
  const t = useT()

  if (email)
    return (
      <div className="recover">
        <p className="note">
          {t('wallet.signedInBefore')}
          <strong>{email}</strong>
          {t('wallet.signedInAfter')}
        </p>
        {admin && <p className="note">{t('wallet.admin')}</p>}
        <Button kind="quiet" onClick={() => void logout()} disabled={busy}>
          {t('wallet.logout')}
        </Button>
      </div>
    )
  if (!login) return null

  const send = (e: FormEvent) => {
    e.preventDefault()
    void requestCode(address).then((ok) => ok && setStep('code'))
  }
  const check = (e: FormEvent) => {
    e.preventDefault()
    void verifyCode(address, code).then((ok) => {
      if (!ok) return
      setCode('')
      setStep('email')
      play('win')
    })
  }

  return step === 'email' ? (
    <form className="restore" onSubmit={send}>
      <label htmlFor="login-email">{t('wallet.loginLabel')}</label>
      <input id="login-email" name="email" type="email" placeholder={t('wallet.emailPlaceholder')} autoComplete="email" inputMode="email" spellCheck={false} value={address} onChange={(e) => setAddress(e.target.value)} />
      <Button type="submit" kind="primary" disabled={busy || address.trim() === ''}>
        {t('wallet.getCode')}
      </Button>
    </form>
  ) : (
    <form className="restore" onSubmit={check}>
      <label htmlFor="login-code">{t('wallet.codeLabel')}</label>
      <input id="login-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
      <Button type="submit" kind="primary" disabled={busy || code.length !== 6}>
        {t('wallet.login')}
      </Button>
      <Button kind="quiet" onClick={() => setStep('email')}>
        {t('wallet.changeEmail')}
      </Button>
    </form>
  )
}

// --- Parrainage (début) ---
const REWARD_LABEL: Record<ReferralState, Key> = {
  pending: 'wallet.reward.pending',
  earned: 'wallet.reward.earned',
  revoked: 'wallet.reward.revoked',
  refused: 'wallet.reward.refused',
}
const day = (at: number) => new Date(at).toLocaleDateString(locale(), { day: 'numeric', month: 'short' })

/** Le lien de parrainage du compte, à partager, et ce qu'il a rapporté. Les crédits sont donnés par le serveur seul. */
function Referral() {
  const login = useWallet((s) => s.login)
  const email = useWallet((s) => s.email)
  const invite = useWallet((s) => s.invite)
  const referral = useWallet((s) => s.referral)
  const loadReferral = useWallet((s) => s.loadReferral)
  const [said, setSaid] = useState('')
  const [tried, setTried] = useState(false)
  const t = useT()

  useEffect(() => {
    if (email) void loadReferral().finally(() => setTried(true))
  }, [email, loadReferral])

  if (!email) {
    if (!login || !invite) return null
    return (
      <p className="note referral__invite">
        {t('wallet.invited', { credits: creditsText(REFERRAL.referee) })}
      </p>
    )
  }

  const copy = async () => {
    if (!referral) return
    try {
      await navigator.clipboard.writeText(referral.link)
      setSaid(t('common.linkCopied'))
    } catch {
      setSaid(t('wallet.copyLinkFail'))
    }
  }
  // Le partage du téléphone quand il existe ; sinon, ou s'il échoue, on copie le lien.
  const share = async () => {
    if (!referral) return
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Établi', text: t('wallet.shareText', { n: num(referral.referee) }), url: referral.link })
        setSaid('')
        return
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return
      }
    }
    await copy()
  }

  return (
    <details className="more referral">
      <summary>{t('wallet.referral')}</summary>
      {!referral ? (
        <p className="note" role="status">
          {tried ? t('wallet.referralFail') : t('common.loading')}
        </p>
      ) : (
        <div className="recover">
          <p className="note">
            {t('wallet.referralRules', { mine: creditsText(referral.referrer), theirs: creditsText(referral.referee), cap: REFERRAL.perMonth })}
          </p>
          <label className="referral__label" htmlFor="referral-link">
            {t('wallet.yourLink')}
          </label>
          <input id="referral-link" className="referral__link" readOnly value={referral.link} onFocus={(e) => e.currentTarget.select()} />
          <div className="referral__acts">
            <Button kind="primary" onClick={() => void share()}>
              {t('wallet.share')}
            </Button>
            <Button onClick={() => void copy()}>{t('wallet.copyLink')}</Button>
          </div>
          <p className="note" role="status">
            {said}
          </p>
          <p>
            {t('wallet.invitedCount')}
            <strong>{referral.invited}</strong>
          </p>
          {referral.rewards.length > 0 && (
            <ul className="referral__list" aria-label={t('wallet.history')}>
              {referral.rewards.map((r, i) => (
                <li key={`${r.at}-${i}`} data-state={r.state}>
                  <span>{day(r.at)}</span>
                  <span>{t(REWARD_LABEL[r.state])}</span>
                  <strong>{r.state === 'earned' ? `+${num(r.credits)}` : r.state === 'pending' ? t('wallet.pendingCredits', { n: num(r.credits) }) : '0'}</strong>
                </li>
              ))}
            </ul>
          )}
          {referral.mine && (
            <p className="note">
              {referral.mine === 'pending'
                ? t('wallet.minePending', { n: creditsText(referral.referee) })
                : referral.mine === 'earned'
                  ? t('wallet.mineEarned', { n: creditsText(referral.referee) })
                  : t('wallet.mineRevoked')}
            </p>
          )}
        </div>
      )}
    </details>
  )
}
// --- Parrainage (fin) ---

/** Solde, paquets à acheter et code de récupération. */
export function CreditsPanel() {
  const credits = useWallet((s) => s.credits)
  const busy = useWallet((s) => s.busy)
  const note = useWallet((s) => s.note)
  const code = useWallet((s) => s.code)
  const open = useWallet((s) => s.open)
  const buy = useWallet((s) => s.buy)
  const restore = useWallet((s) => s.restore)
  const peek = useWallet((s) => s.peek)
  const previous = useWallet((s) => s.previous)
  const email = useWallet((s) => s.email)
  const admin = useWallet((s) => s.admin)
  const withdraw = useWallet((s) => s.withdraw)
  const [entry, setEntry] = useState('')
  const [pending, setPending] = useState<{ code: string; credits: number }>()
  const [copied, setCopied] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const t = useT()

  useEffect(() => {
    const opener = document.querySelector<HTMLElement>('[data-wallet]')
    box.current?.focus()
    const outside = (e: Event) => {
      if (!box.current?.contains(e.target as Node) && !(e.target as Element).closest('[data-wallet], #debloquer')) open(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      open(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', key)
      if (document.activeElement === document.body) opener?.focus()
    }
  }, [open])

  const copy = async () => {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopied(t('wallet.codeCopied'))
    } catch {
      setCopied(t('wallet.copyCodeFail'))
    }
  }

  // On regarde d'abord ce que contient le portefeuille de ce code : le remplacer sans le dire serait un piège.
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void peek(entry).then((found) => {
      if (found !== undefined) setPending({ code: entry.trim(), credits: found })
    })
  }
  const replace = () => {
    if (!pending) return
    void restore(pending.code).then((ok) => {
      if (!ok) return
      setPending(undefined)
      setEntry('')
      play('win')
    })
  }

  return (
    <div ref={box} className="pop pop--credits glass" role="dialog" aria-label={t('wallet.title')} tabIndex={-1}>
      <div className="credits">
        <p className="credits__big">{admin ? t('wallet.unlimitedShort') : num(credits)}</p>
        <p className="note">
          {admin ? t('wallet.adminNote') : t('wallet.creditsWord')}
          {t('wallet.prices')}
        </p>
      </div>
      <Account />
      <ul className="packs" aria-label={t('wallet.buy')}>
        {PACKS.map((p) => (
          <li key={p.id}>
            <button type="button" className="pack" data-sound="select" aria-disabled={busy} onClick={() => !busy && void buy(p.id, stateQuery())}>
              <span className="pack__main">
                <strong>{creditsText(p.credits)}</strong>
                <small>{setups(p.credits)}</small>
              </span>
              <span className="pack__price">{euroCents(p.cents)}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="note" role="status">
        {note}
      </p>
      <Referral />
      {withdraw && (
        <p className="note">
          <a href="/retractation.html">{t('shell.withdraw')}</a>
        </p>
      )}
      {/* Connecté, le jeton de l'appareil est une session : le montrer comme « code » permettrait d'ouvrir le compte ailleurs. */}
      {!email && (
      <details className="more">
        <summary>{t('wallet.recovery')}</summary>
        <div className="recover">
          <p className="note">{t('wallet.recoveryNote')}</p>
          {code ? (
            <>
              <code className="code">{code}</code>
              <Button onClick={() => void copy()}>{t('wallet.copyCode')}</Button>
              <p className="note" role="status">
                {copied}
              </p>
            </>
          ) : (
            <p className="note">{t('wallet.afterPurchase')}</p>
          )}
          {previous && (
            <>
              <p className="note">{t('wallet.previous')}</p>
              <code className="code">{previous}</code>
            </>
          )}
          {pending ? (
            <div className="restore">
              <p>
                {t('wallet.replaceWarn', { found: creditsText(pending.credits), here: creditsText(credits) })}
              </p>
              <Button onClick={replace} disabled={busy}>
                {t('wallet.replace')}
              </Button>
              <Button kind="quiet" onClick={() => setPending(undefined)}>
                {t('common.cancel')}
              </Button>
            </div>
          ) : (
          <form className="restore" onSubmit={submit}>
            <label htmlFor="restore-code">{t('wallet.restoreLabel')}</label>
            <input id="restore-code" name="restore-code" autoComplete="off" spellCheck={false} value={entry} aria-describedby="restore-note" aria-invalid={note !== '' && entry.trim() !== '' ? true : undefined} onChange={(e) => setEntry(e.target.value)} />
            <p id="restore-note" className="note" role="alert">
              {entry.trim() !== '' ? note : ''}
            </p>
            <p className="note">{t('wallet.restoreNote')}</p>
            <Button type="submit" disabled={busy || entry.trim() === ''}>
              {t('wallet.restore')}
            </Button>
          </form>
          )}
        </div>
      </details>
      )}
    </div>
  )
}

const VERB: Record<Section, Key> = { pc: 'wallet.verb.pc', peripheriques: 'wallet.verb.peripheriques', confort: 'wallet.verb.confort' }

/** Ce qu'il reste à débloquer dans ces sections, et le moyen de le faire. */
export function Unlock({ focus, title, blurb }: { focus: readonly Section[]; title: string; blurb?: string }) {
  const { paywall, locked, prints } = useAccess()
  const credits = useWallet((s) => s.credits)
  const busy = useWallet((s) => s.busy)
  const unlock = useWallet((s) => s.unlock)
  const open = useWallet((s) => s.open)
  const t = useT()
  if (!paywall) return null

  const here = focus.filter((s) => locked.includes(s))
  if (here.length === 0) return <p className="note unlocked" role="status">{t('wallet.unlocked')}</p>

  const run = async (sections: readonly Section[]) => {
    const keys = Object.fromEntries(sections.map((s) => [s, prints[s]]))
    if (await unlock(keys)) {
      play('win')
      // La carte de déblocage disparaît avec le bouton : le focus passe au titre de l'étape au lieu de se perdre.
      document.querySelector<HTMLElement>('.panel h1')?.focus({ preventScroll: true })
    }
  }
  const apart = locked.reduce((n, s) => n + SECTION_PRICE[s], 0)
  const together = locked.length >= 2 ? price(locked) : 0
  const cheapest = Math.min(together || Infinity, ...here.map((s) => SECTION_PRICE[s]))
  const missing = cheapest - credits

  return (
    <section id="debloquer" className="unlock" aria-label={t('wallet.unlock')} tabIndex={-1}>
      <h2>{title}</h2>
      <p>{blurb ?? t(focus.includes('pc') ? 'wallet.blurbPc' : 'wallet.blurbSetup')}</p>
      <div className="unlock__acts">
        {here.map((s) => (
          <button key={s} type="button" className={`btn unlock__btn${together ? '' : ' btn--primary'}`} disabled={busy} data-sound="select" onClick={() => void run([s])}>
            <span>{t(VERB[s])}</span>
            <span className="unlock__cost">{creditsText(SECTION_PRICE[s])}</span>
          </button>
        ))}
        {together > 0 && (
          <button type="button" className="btn btn--primary unlock__btn" disabled={busy} data-sound="select" onClick={() => void run(locked)}>
            <span>{locked.length === 3 ? t('wallet.unlockFull') : t('wallet.unlockRest')}</span>
            <span className="unlock__cost">
              {creditsText(together)}
              <small>{t('wallet.insteadOf', { n: creditsText(apart) })}</small>
            </span>
          </button>
        )}
      </div>
      <p className="note">
        {t('wallet.youHave', { credits: creditsText(credits) })}
        {missing > 0 ? t('wallet.missing', { n: num(missing) }) : ''}
      </p>
      <Button kind="quiet" onClick={() => open(true)}>
        {t('wallet.topUp')}
      </Button>
    </section>
  )
}

/** Une ligne de l'aperçu qu'il faut débloquer : le nom de la pièce et son prix restent cachés. */
export function LockedRow({ label }: { label: string }) {
  const t = useT()
  const go = () => {
    const card = document.getElementById('debloquer')
    card?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    card?.focus({ preventScroll: true })
  }
  return (
    <li className="row row--locked">
      <button type="button" className="row__main" onClick={go}>
        <span className="row__kind">{label}</span>
        <span className="masked" aria-hidden="true" style={{ '--w': `${9 + (label.length % 5) * 2}ch` } as CSSProperties} />
        <span className="visually-hidden">{t('wallet.reserved')}</span>
        <span className="row__why">{t('wallet.toUnlock')}</span>
        <span className="row__more">{t('wallet.how')}</span>
      </button>
      <div className="row__side">
        <span className="lock" aria-hidden="true">
          <Glyph name="lock" />
        </span>
      </div>
    </li>
  )
}
