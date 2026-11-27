import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { PACKS, SECTION_PRICE, creditsText, euroCents, price, type Section } from '../core/credits'
import { REFERRAL, type ReferralState } from '../core/referral'
import { useAccess } from '../state/access'
import { play } from '../state/sound'
import { useWallet } from '../state/wallet'
import { stateQuery } from '../state/workspace'
import { Button } from './controls'
import { Glyph } from './glyphs'

const setups = (credits: number) => `${credits / 1000} setup${credits >= 2000 ? 's' : ''} complet${credits >= 2000 ? 's' : ''}`

/** Le solde, dans la barre du haut. Absent quand le site ne fait pas payer. */
export function CreditsButton() {
  const paywall = useWallet((s) => s.paywall && s.ready)
  const credits = useWallet((s) => s.credits)
  const panel = useWallet((s) => s.panel)
  const open = useWallet((s) => s.open)
  const login = useWallet((s) => s.login)
  const email = useWallet((s) => s.email)
  const admin = useWallet((s) => s.admin)
  if (!paywall) return null
  return (
    <>
      {login && !email && (
        <button type="button" className="icon icon--credits icon--login" aria-haspopup="dialog" aria-expanded={panel} data-wallet data-sound="open" onClick={() => open(!panel)}>
          Se connecter
        </button>
      )}
      <button type="button" className="icon icon--credits" aria-label={admin ? 'Crédits illimités (admin)' : `Mes crédits : ${credits}`} title="Mes crédits" aria-haspopup="dialog" aria-expanded={panel} data-wallet data-sound="open" onClick={() => open(!panel)}>
        <Glyph name="coin" />
        <span>{admin ? '∞' : credits.toLocaleString('fr-FR')}</span>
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

  if (email)
    return (
      <div className="recover">
        <p className="note">
          Connecté avec <strong>{email}</strong>. Tes crédits te suivent sur tous tes appareils.
        </p>
        {admin && <p className="note">Compte admin : tout se débloque sans dépenser de crédits.</p>}
        <Button kind="quiet" onClick={() => void logout()} disabled={busy}>
          Se déconnecter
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
      <label htmlFor="login-email">Se connecter pour retrouver tes crédits sur tous tes appareils</label>
      <input id="login-email" name="email" type="email" placeholder="toi@exemple.fr" autoComplete="email" inputMode="email" spellCheck={false} value={address} onChange={(e) => setAddress(e.target.value)} />
      <Button type="submit" kind="primary" disabled={busy || address.trim() === ''}>
        Recevoir un code par e-mail
      </Button>
    </form>
  ) : (
    <form className="restore" onSubmit={check}>
      <label htmlFor="login-code">Code à 6 chiffres reçu par e-mail</label>
      <input id="login-code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} />
      <Button type="submit" kind="primary" disabled={busy || code.length !== 6}>
        Se connecter
      </Button>
      <Button kind="quiet" onClick={() => setStep('email')}>
        Changer d’adresse
      </Button>
    </form>
  )
}

// --- Parrainage (début) ---
const REWARD_LABEL: Record<ReferralState, string> = {
  pending: 'En attente de son premier achat',
  earned: 'Gagné',
  revoked: 'Repris : achat remboursé',
  refused: 'Plafond du mois atteint',
}
const day = (at: number) => new Date(at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

/** Le lien de parrainage du compte, à partager, et ce qu'il a rapporté. Les crédits sont donnés par le serveur seul. */
function Referral() {
  const login = useWallet((s) => s.login)
  const email = useWallet((s) => s.email)
  const invite = useWallet((s) => s.invite)
  const referral = useWallet((s) => s.referral)
  const loadReferral = useWallet((s) => s.loadReferral)
  const [said, setSaid] = useState('')
  const [tried, setTried] = useState(false)

  useEffect(() => {
    if (email) void loadReferral().finally(() => setTried(true))
  }, [email, loadReferral])

  if (!email) {
    if (!login || !invite) return null
    return (
      <p className="note referral__invite">
        Un ami t’a invité. Connecte-toi avec une nouvelle adresse puis fais ton premier achat : tu reçois {creditsText(REFERRAL.referee)} de plus, et lui aussi est récompensé.
      </p>
    )
  }

  const copy = async () => {
    if (!referral) return
    try {
      await navigator.clipboard.writeText(referral.link)
      setSaid('Lien copié.')
    } catch {
      setSaid('Copie impossible ici : sélectionne le lien et copie-le.')
    }
  }
  // Le partage du téléphone quand il existe ; sinon, ou s'il échoue, on copie le lien.
  const share = async () => {
    if (!referral) return
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Établi', text: `Compose ton PC et ton setup sur Établi. Avec mon lien, ton premier achat de crédits t’en donne ${referral.referee} de plus.`, url: referral.link })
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
      <summary>Parrainage</summary>
      {!referral ? (
        <p className="note" role="status">
          {tried ? 'Le parrainage n’a pas pu être chargé. Rouvre le panneau pour réessayer.' : 'Chargement…'}
        </p>
      ) : (
        <div className="recover">
          <p className="note">
            Quand une personne invitée crée son compte avec ton lien et fait son premier achat, tu gagnes {creditsText(referral.referrer)} et elle {creditsText(referral.referee)}. Rien à l’inscription seule. Si cet achat est remboursé, les deux bonus sont repris.
          </p>
          <label className="referral__label" htmlFor="referral-link">
            Ton lien
          </label>
          <input id="referral-link" className="referral__link" readOnly value={referral.link} onFocus={(e) => e.currentTarget.select()} />
          <div className="referral__acts">
            <Button kind="primary" onClick={() => void share()}>
              Partager
            </Button>
            <Button onClick={() => void copy()}>Copier le lien</Button>
          </div>
          <p className="note" role="status">
            {said}
          </p>
          <p>
            Personnes invitées : <strong>{referral.invited}</strong>
          </p>
          {referral.rewards.length > 0 && (
            <ul className="referral__list" aria-label="Historique du parrainage">
              {referral.rewards.map((r, i) => (
                <li key={`${r.at}-${i}`} data-state={r.state}>
                  <span>{day(r.at)}</span>
                  <span>{REWARD_LABEL[r.state]}</span>
                  <strong>{r.state === 'earned' ? `+${r.credits.toLocaleString('fr-FR')}` : r.state === 'pending' ? `+${r.credits.toLocaleString('fr-FR')} à venir` : '0'}</strong>
                </li>
              ))}
            </ul>
          )}
          {referral.mine && (
            <p className="note">
              {referral.mine === 'pending'
                ? `Tu as été invité : ton premier achat te donnera ${creditsText(referral.referee)} de plus.`
                : referral.mine === 'earned'
                  ? `Ton parrainage t’a rapporté ${creditsText(referral.referee)}.`
                  : referral.mine === 'revoked'
                    ? 'Ton bonus de parrainage a été repris avec le remboursement.'
                    : 'Ton parrain avait atteint son plafond du mois : pas de bonus cette fois.'}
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
      setCopied('Code copié.')
    } catch {
      setCopied('Copie impossible ici : sélectionne le code et copie-le.')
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
    <div ref={box} className="pop pop--credits glass" role="dialog" aria-label="Mes crédits" tabIndex={-1}>
      <div className="credits">
        <p className="credits__big">{admin ? 'Illimité' : credits.toLocaleString('fr-FR')}</p>
        <p className="note">{admin ? 'Accès admin pour tester.' : 'crédits.'} Un setup complet en coûte 1 000, le PC seul 500.</p>
      </div>
      <Account />
      <ul className="packs" aria-label="Acheter des crédits">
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
          <a href="/retractation.html">Renoncer au contrat ici</a>
        </p>
      )}
      {/* Connecté, le jeton de l'appareil est une session : le montrer comme « code » permettrait d'ouvrir le compte ailleurs. */}
      {!email && (
      <details className="more">
        <summary>Code de récupération</summary>
        <div className="recover">
          <p className="note">Ce code ouvre tes crédits sur un autre appareil. Garde-le, ne le partage pas.</p>
          {code ? (
            <>
              <code className="code">{code}</code>
              <Button onClick={() => void copy()}>Copier le code</Button>
              <p className="note" role="status">
                {copied}
              </p>
            </>
          ) : (
            <p className="note">Il apparaît après ton premier achat.</p>
          )}
          {previous && (
            <>
              <p className="note">Code de ton portefeuille d’avant, pour y revenir :</p>
              <code className="code">{previous}</code>
            </>
          )}
          {pending ? (
            <div className="restore">
              <p>
                Ce code ouvre un portefeuille de {creditsText(pending.credits)}. Celui de cet appareil, {creditsText(credits)}, sera remplacé. Ne le fais que si ce code est le tien.
              </p>
              <Button onClick={replace} disabled={busy}>
                Remplacer
              </Button>
              <Button kind="quiet" onClick={() => setPending(undefined)}>
                Annuler
              </Button>
            </div>
          ) : (
          <form className="restore" onSubmit={submit}>
            <label htmlFor="restore-code">Retrouver un portefeuille avec son code</label>
            <input id="restore-code" name="restore-code" autoComplete="off" spellCheck={false} value={entry} aria-describedby="restore-note" aria-invalid={note !== '' && entry.trim() !== '' ? true : undefined} onChange={(e) => setEntry(e.target.value)} />
            <p id="restore-note" className="note" role="alert">
              {entry.trim() !== '' ? note : ''}
            </p>
            <p className="note">Cela remplace le portefeuille de cet appareil. S’il lui reste des crédits, copie d’abord son code.</p>
            <Button type="submit" disabled={busy || entry.trim() === ''}>
              Retrouver
            </Button>
          </form>
          )}
        </div>
      </details>
      )}
    </div>
  )
}

const VERB: Record<Section, string> = { pc: 'Débloquer le PC', peripheriques: 'Débloquer écran et périphériques', confort: 'Débloquer bureau et confort' }

const BLURB_PC = 'Tu vois déjà le processeur et la carte graphique. Le reste du PC, avec où l’acheter, se débloque ici.'
const BLURB_SETUP = 'Tu vois déjà un article de chaque partie. Le reste, avec où l’acheter, se débloque ici.'

/** Ce qu'il reste à débloquer dans ces sections, et le moyen de le faire. */
export function Unlock({ focus, title, blurb }: { focus: readonly Section[]; title: string; blurb?: string }) {
  const { paywall, locked, prints } = useAccess()
  const credits = useWallet((s) => s.credits)
  const busy = useWallet((s) => s.busy)
  const unlock = useWallet((s) => s.unlock)
  const open = useWallet((s) => s.open)
  if (!paywall) return null

  const here = focus.filter((s) => locked.includes(s))
  if (here.length === 0) return <p className="note unlocked" role="status">Débloqué pour ces réglages. Si tu changes le budget, l’usage ou la netteté, c’est une autre config à débloquer.</p>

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
    <section id="debloquer" className="unlock" aria-label="Débloquer" tabIndex={-1}>
      <h2>{title}</h2>
      <p>{blurb ?? (focus.includes('pc') ? BLURB_PC : BLURB_SETUP)}</p>
      <div className="unlock__acts">
        {here.map((s) => (
          <button key={s} type="button" className={`btn unlock__btn${together ? '' : ' btn--primary'}`} disabled={busy} data-sound="select" onClick={() => void run([s])}>
            <span>{VERB[s]}</span>
            <span className="unlock__cost">{creditsText(SECTION_PRICE[s])}</span>
          </button>
        ))}
        {together > 0 && (
          <button type="button" className="btn btn--primary unlock__btn" disabled={busy} data-sound="select" onClick={() => void run(locked)}>
            <span>{locked.length === 3 ? 'Débloquer le setup complet' : 'Débloquer tout le reste'}</span>
            <span className="unlock__cost">
              {creditsText(together)}
              <small>au lieu de {creditsText(apart)}</small>
            </span>
          </button>
        )}
      </div>
      <p className="note">
        Tu as {creditsText(credits)}.{missing > 0 ? ` Il t’en manque ${missing.toLocaleString('fr-FR')} pour le premier déblocage.` : ''}
      </p>
      <Button kind="quiet" onClick={() => open(true)}>
        Recharger mes crédits
      </Button>
    </section>
  )
}

/** Une ligne de l'aperçu qu'il faut débloquer : le nom de la pièce et son prix restent cachés. */
export function LockedRow({ label }: { label: string }) {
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
        <span className="visually-hidden">Réservé.</span>
        <span className="row__why">À débloquer pour la voir.</span>
        <span className="row__more">Voir comment débloquer</span>
      </button>
      <div className="row__side">
        <span className="lock" aria-hidden="true">
          <Glyph name="lock" />
        </span>
      </div>
    </li>
  )
}
