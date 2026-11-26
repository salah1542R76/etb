/** Même requête que le bloc « téléphone en portrait » de ios.css : tiroir en bas plutôt que panneau à gauche. */
export const PORTRAIT_PHONE = '(max-width: 35.49rem), (max-width: 48rem) and (orientation: portrait), (max-width: 48rem) and (min-height: 30.01rem)'

/** Tiroir replié : la poignée, le titre et le bouton du bas restent visibles. */
export const PEEK = 132

/**
 * Arrêts du tiroir, en px : replié, milieu, plein.
 * Le milieu reprend les hauteurs par défaut du CSS (42dvh, 34dvh pour la visite).
 * Le plein suit la hauteur maxi du CSS, sinon le dernier arrêt n'est jamais atteint et le cycle saute.
 */
export function sheetStops(viewport: number, max: number, fit: boolean): number[] {
  const full = Math.round(Math.max(PEEK, max))
  const mid = Math.round(Math.min(full, Math.max(PEEK, viewport * (fit ? 0.34 : 0.42))))
  return [...new Set([PEEK, mid, full])]
}

export const nearest = (stops: number[], now: number) => stops.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a))

/** Une touche sur la poignée passe à l'arrêt suivant ; après le plein, on revient au replié. */
export const nextStop = (stops: number[], now: number) => stops[(stops.indexOf(nearest(stops, now)) + 1) % stops.length]!
