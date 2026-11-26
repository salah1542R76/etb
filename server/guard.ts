export interface GuardOptions {
  /** Appels permis par visiteur dans la fenêtre. */
  perIp: number
  windowMs: number
  /** Appels permis par jour, tous visiteurs confondus : la protection de la facture. */
  daily: number
  now?: () => number
}

export interface Verdict {
  ok: boolean
  reason?: 'visiteur' | 'jour'
  /** Secondes à attendre. */
  retryAfter: number
}

/** Le compteur du jour, la seule partie qui protège la facture et qui doit survivre à un redémarrage. */
export interface DayCount {
  day: number
  spent: number
}

export interface Guard {
  take(ip: string): Verdict
  size(): number
  /** Le compteur du jour, à mettre de côté pour le reprendre après un redémarrage. */
  snapshot(): DayCount
  /** Reprend un compteur mis de côté. Celui d'un autre jour ou un état abîmé est ignoré. */
  restore(saved: DayCount): void
}

const DAY = 24 * 3600_000

/** Adresse du visiteur donnée par l'hébergeur. Le plafond du jour protège si elle est falsifiée. */
export const visitor = (c: { req: { header(name: string): string | undefined } }): string =>
  c.req.header('cf-connecting-ip') || c.req.header('x-real-ip') || c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() || 'local'

/** Une adresse venue d'un en-tête que le visiteur peut écrire ne doit pas pouvoir gonfler la mémoire. */
const KEY_MAX = 64
const TABLE_MAX = 20_000

export function createGuard({ perIp, windowMs, daily, now = Date.now }: GuardOptions): Guard {
  const visitors = new Map<string, { start: number; count: number }>()
  let day = -1
  let spent = 0

  return {
    take(ip) {
      const t = now()
      const today = Math.floor(t / DAY)
      if (today !== day) {
        day = today
        spent = 0
      }
      // Plafond du jour atteint : on refuse sans rien retenir, pour que des adresses inventées ne remplissent pas la mémoire.
      if (spent >= daily) return { ok: false, reason: 'jour', retryAfter: Math.ceil(((today + 1) * DAY - t) / 1000) }
      const key = ip.slice(0, KEY_MAX)
      if (visitors.size > 5000) for (const [k, v] of visitors) if (t - v.start >= windowMs) visitors.delete(k)
      if (visitors.size >= TABLE_MAX) visitors.delete(visitors.keys().next().value!)

      let visitor = visitors.get(key)
      if (!visitor || t - visitor.start >= windowMs) {
        visitor = { start: t, count: 0 }
        visitors.set(key, visitor)
      }
      if (visitor.count >= perIp) return { ok: false, reason: 'visiteur', retryAfter: Math.ceil((visitor.start + windowMs - t) / 1000) }
      visitor.count++
      spent++
      return { ok: true, retryAfter: 0 }
    },
    size: () => visitors.size,
    snapshot: () => ({ day, spent }),
    restore(saved) {
      const valid = Number.isInteger(saved?.day) && Number.isInteger(saved?.spent) && saved.spent >= 0
      if (valid && saved.day === Math.floor(now() / DAY)) {
        day = saved.day
        spent = saved.spent
      }
    },
  }
}
