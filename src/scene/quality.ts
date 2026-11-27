/** Ce que l'appareil laisse voir de lui : de quoi choisir le niveau de rendu sans mesurer. */
export interface Device {
  /** Doigt plutôt que souris : téléphone ou tablette. */
  coarse: boolean
  cores: number
  /** Go de mémoire annoncés (Chrome seulement). */
  memory?: number
  /** Mouvement réduit demandé. */
  calm: boolean
}

export interface Tier {
  /** Téléphone ou petite machine : moins de lumières, de poussières, d'ombres. */
  simple: boolean
  /** Occlusion, halo et lissage en passes : trop lourds pour un téléphone, qui garde le lissage natif. */
  effects: boolean
  dpr: [number, number]
  /** Images par seconde quand rien ne bouge sous le doigt ; 0 : seulement quand quelque chose change. */
  idleFps: number
}

export function pickTier({ coarse, cores, memory, calm }: Device): Tier {
  const simple = coarse || cores <= 4 || (memory !== undefined && memory <= 4)
  return { simple, effects: !simple, dpr: simple ? [1, 1.5] : [1, 2], idleFps: calm ? 0 : simple ? 30 : 60 }
}

/**
 * Faut-il dessiner une image maintenant ? Oui tant que la personne agit (`busyUntil`),
 * sinon au rythme de repos. La marge de 2 ms rattrape le battement de l'écran, sinon 30 i/s tombe à 20.
 */
export function shouldDraw(now: number, last: number, busyUntil: number, idleFps: number): boolean {
  if (now < busyUntil) return true
  return idleFps > 0 && now - last >= 1000 / idleFps - 2
}
