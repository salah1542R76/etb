/** Même requête que le bloc « téléphone en portrait » de ios.css : tiroir en bas plutôt que panneau à gauche. */
export const PORTRAIT_PHONE = '(max-width: 35.49rem), (max-width: 48rem) and (orientation: portrait), (max-width: 48rem) and (min-height: 30.01rem)'

/** Tiroir replié : la poignée, le titre et le bouton du bas restent visibles. */
export const PEEK = 132

/**
 * Arrêts du tiroir, en px : replié, milieu, plein.
 * Le milieu reprend les hauteurs par défaut du CSS (--sheet-rest : 42dvh, 34dvh pour la visite).
 * Le plein suit la hauteur maxi du CSS, sinon le dernier arrêt n'est jamais atteint et le cycle saute.
 */
export function sheetStops(viewport: number, max: number, fit: boolean): number[] {
  const full = Math.round(Math.max(PEEK, max))
  const mid = Math.round(Math.min(full, Math.max(PEEK, viewport * (fit ? 0.34 : 0.42))))
  return [...new Set([PEEK, mid, full])]
}

export const nearest = (stops: number[], now: number) => stops.reduce((a, b) => (Math.abs(b - now) < Math.abs(a - now) ? b : a))

/** Au-delà de cette vitesse (px/ms, soit 500 px/s), un lâcher compte comme un lancer. */
export const FLICK = 0.5

/**
 * Arrêt où se pose le tiroir au lâcher, en indice dans `stops`.
 * `v` : vitesse du doigt en px/ms, positive quand le tiroir monte. Un lancer va à l'arrêt suivant dans son sens, sinon le plus proche.
 */
export function settle(stops: number[], h: number, v: number): number {
  if (v > FLICK) {
    const up = stops.findIndex((s) => s > h + 1)
    return up === -1 ? stops.length - 1 : up
  }
  if (v < -FLICK) {
    let down = stops.length - 1
    while (down > 0 && stops[down]! >= h - 1) down--
    return down
  }
  return stops.indexOf(nearest(stops, h))
}

/**
 * Vitesse au lâcher en px/ms, positive quand le doigt monte, tirée des points [y, temps] du geste.
 * Seuls les points des 100 dernières ms comptent : un doigt resté immobile avant de lâcher n'envoie plus de mouvement, ce n'est pas un lancer.
 */
export function releaseSpeed(trail: [number, number][], now: number): number {
  const recent = trail.filter(([, at]) => now - at < 100)
  if (recent.length < 2 || now - recent[recent.length - 1]![1] > 60) return 0
  const [y0, t0] = recent[0]!
  const [y1, t1] = recent[recent.length - 1]!
  return t1 > t0 ? (y0 - y1) / (t1 - t0) : 0
}

/** Sous le replié, le tiroir résiste au lieu de suivre le doigt ; au-dessus du plein, il s'arrête net (sinon un vide s'ouvre sous lui). */
export const follow = (stops: number[], h: number) => {
  const low = stops[0]!
  return h < low ? low - (low - h) * 0.3 : Math.min(h, stops[stops.length - 1]!)
}

/**
 * Glissé commencé dans le contenu : le tiroir le prend-il, ou la liste défile-t-elle ?
 * `dy` > 0 quand le doigt descend. Horizontal : carrousel ou curseur, jamais le tiroir.
 * Vers le bas, seulement si la liste est déjà en haut ; vers le haut, tant que le tiroir n'est pas en grand.
 */
export function sheetTakes(dx: number, dy: number, atTop: boolean, atFull: boolean): boolean {
  if (Math.abs(dx) >= Math.abs(dy)) return false
  return dy > 0 ? atTop : !atFull
}
