import { Hono } from 'hono'
import { describe, expect, test } from 'vitest'
import { createGuard } from '../server/guard'
import { isHttps, securityHeaders } from '../server/headers'
import { JOURNAL_MAX, openLedgerOn } from '../server/ledger-core'

const W = 'a'.repeat(64)
const DAY = 24 * 3600_000

describe('plafond du jour qui survit à un réveil du serveur (Cloudflare endort l’objet quand il est inactif)', () => {
  test('un plafond déjà atteint avant l’endormissement reste atteint après', () => {
    const now = Date.UTC(2026, 10, 25, 12)
    const before = createGuard({ perIp: 100, windowMs: 1000, daily: 2, now: () => now })
    before.take('a')
    before.take('b')
    const saved = before.snapshot()

    const after = createGuard({ perIp: 100, windowMs: 1000, daily: 2, now: () => now })
    after.restore(saved)
    expect(after.take('c')).toMatchObject({ ok: false, reason: 'jour' })
  })

  test('le compteur d’une veille est ignoré', () => {
    let now = Date.UTC(2026, 10, 25, 12)
    const guard = createGuard({ perIp: 100, windowMs: 1000, daily: 1, now: () => now })
    guard.take('a')
    const saved = guard.snapshot()
    now += DAY
    const next = createGuard({ perIp: 100, windowMs: 1000, daily: 1, now: () => now })
    next.restore(saved)
    expect(next.take('a').ok).toBe(true)
  })

  test('un état abîmé ne bloque ni ne débloque personne', () => {
    const guard = createGuard({ perIp: 100, windowMs: 1000, daily: 1 })
    guard.restore({ day: Number.NaN, spent: -5 })
    guard.restore({ day: 'x', spent: 'y' } as never)
    expect(guard.take('a').ok).toBe(true)
    expect(guard.take('b')).toMatchObject({ ok: false, reason: 'jour' })
  })

  test('l’instantané suit les appels acceptés, pas les refusés', () => {
    const guard = createGuard({ perIp: 1, windowMs: 60_000, daily: 10 })
    guard.take('a')
    guard.take('a')
    expect(guard.snapshot().spent).toBe(1)
  })
})

describe('registre : journal borné et copie cohérente', () => {
  test('le journal garde les derniers mouvements, jamais plus que JOURNAL_MAX', async () => {
    const ledger = openLedgerOn({})
    for (let i = 0; i < JOURNAL_MAX + 3; i++) await ledger.grant(W, 1, `cs_${i}`)
    const journal = ledger.journal()
    expect(journal).toHaveLength(JOURNAL_MAX)
    expect(journal.at(-1)?.ref).toBe(`cs_${JOURNAL_MAX + 2}`)
    // Les crédits, eux, ne dépendent pas du journal.
    expect(ledger.view(W).credits).toBe(JOURNAL_MAX + 3)
  })

  test('un achat dont le journal a été tronqué ne peut toujours pas être compté deux fois', async () => {
    const ledger = openLedgerOn({})
    for (let i = 0; i < JOURNAL_MAX + 3; i++) await ledger.grant(W, 1, `cs_${i}`)
    expect(await ledger.grant(W, 1, 'cs_0')).toBe(false)
  })

  test('la copie reprend les mouvements déjà demandés mais pas encore écrits', async () => {
    const ledger = openLedgerOn({})
    const pending = ledger.grant(W, 1000, 'cs_1')
    const text = await ledger.snapshot()
    await pending
    const copy = JSON.parse(text)
    expect(copy.v).toBe(1)
    expect(copy.wallets[W].credits).toBe(1000)
  })

  test('la copie se relit comme un registre : on repart d’elle sans rien perdre', async () => {
    const first = openLedgerOn({})
    await first.grant(W, 1000, 'cs_1', 'pi_1')
    const second = openLedgerOn({ initial: await first.snapshot() })
    expect(second.view(W).credits).toBe(1000)
    expect(await second.grant(W, 1000, 'cs_1', 'pi_1')).toBe(false)
  })
})

describe('en-têtes et protocole', () => {
  const app = new Hono()
  app.use('*', securityHeaders)
  app.get('/', (c) => c.text('ok'))
  const ask = (headers: Record<string, string> = {}) => app.request('http://site.test/', { headers })

  test('les en-têtes de sécurité sont posés', async () => {
    const res = await ask()
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('content-security-policy')).toContain("frame-ancestors 'self'")
  })

  test('HSTS seulement quand le visiteur est en https, d’après le premier protocole de la liste', async () => {
    expect((await ask({ 'x-forwarded-proto': 'https' })).headers.get('strict-transport-security')).not.toBeNull()
    expect((await ask({ 'x-forwarded-proto': 'https,http' })).headers.get('strict-transport-security')).not.toBeNull()
    expect((await ask({ 'x-forwarded-proto': 'http,https' })).headers.get('strict-transport-security')).toBeNull()
    expect((await ask()).headers.get('strict-transport-security')).toBeNull()
  })

  test('isHttps lit l’en-tête, sinon l’adresse reçue', () => {
    const ctx = (url: string, proto?: string) => ({ req: { url, header: (n: string) => (n === 'x-forwarded-proto' ? proto : undefined) } })
    expect(isHttps(ctx('http://a.test/', 'https'))).toBe(true)
    expect(isHttps(ctx('https://a.test/'))).toBe(true)
    expect(isHttps(ctx('http://a.test/', 'http'))).toBe(false)
  })
})
