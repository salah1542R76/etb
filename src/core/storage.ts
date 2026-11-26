import { findGame, type Game } from './games'

/** Windows 11 demande au moins 64 Go (learn.microsoft.com, lu le 25/11/2026) : on réserve cette place. */
export const SYSTEM_GB = 64

/**
 * Un disque « 1 To » compte 1000 milliards d'octets, Windows les compte par 1024 :
 * il affiche environ 931 Go. C'est cette place-là qu'on remplit vraiment.
 */
export const usableGb = (gb: number) => Math.floor((gb * 1e9) / 2 ** 30)

export interface Fill {
  /** Place montrée par Windows. */
  capacity: number
  /** Windows plus les jeux. */
  used: number
  free: number
  /** Part remplie, de 0 à 100. */
  pct: number
  over: boolean
  /** Combien de Go manquent quand ça déborde. */
  missing: number
  games: Game[]
  /** Un jeu de plus tiendrait-il encore ? */
  fits(game: Game): boolean
}

export function fill(ssdGb: number, installed: readonly string[]): Fill {
  const capacity = usableGb(ssdGb)
  const games = [...new Set(installed)].flatMap((id) => {
    const g = findGame(id)
    return g?.size ? [g] : []
  })
  const used = SYSTEM_GB + games.reduce((sum, g) => sum + g.size!.gb, 0)
  const free = Math.max(0, capacity - used)
  return {
    capacity,
    used,
    free,
    pct: Math.min(100, Math.floor((used / capacity) * 100)),
    over: used > capacity,
    missing: Math.max(0, used - capacity),
    games,
    fits: (g) => !!g.size && g.size.gb <= free,
  }
}
