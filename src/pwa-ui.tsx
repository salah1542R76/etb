import { applyUpdate, install, installMode, standalone, usePwa } from './pwa'

/** Petit bandeau quand une nouvelle version est prête ; la page ne se recharge que si on le demande. */
export function UpdateToast() {
  const waiting = usePwa((s) => s.waiting)
  if (!waiting) return null
  return (
    <div className="pwa-update glass" role="status">
      <span>Nouvelle version disponible</span>
      <button type="button" className="btn btn--primary" onClick={applyUpdate}>
        Recharger
      </button>
    </div>
  )
}

/** Ligne de Réglages : le bouton du navigateur quand il existe, sinon le geste à faire sur iPhone et iPad. */
export function InstallRow() {
  const prompt = usePwa((s) => s.prompt)
  const installed = usePwa((s) => s.installed)
  const mode = installMode({ standalone: installed || standalone(), prompt: !!prompt, ua: navigator.userAgent, touchPoints: navigator.maxTouchPoints })
  if (mode === 'installee' || mode === 'aucun') return null
  return (
    <div className="pwa-install">
      {mode === 'bouton' ? (
        <button type="button" className="btn" onClick={() => void install()}>
          Installer l’appli
        </button>
      ) : (
        <p className="note">
          Pour installer l’appli : touche <strong>Partager</strong>, puis <strong>Sur l’écran d’accueil</strong>.
        </p>
      )}
    </div>
  )
}
