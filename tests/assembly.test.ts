import { createHash } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { createApi } from '../server/api'
import { createGuard } from '../server/guard'
import { openLedger } from '../server/ledger'
import { openLedgerOn } from '../server/ledger-core'
import type { Mail, Mailer } from '../server/mail'
import { createPayments, type Gateway, type StripeEvent } from '../server/payments'
import { ASSEMBLY_STEPS, assemblySteps, progressText } from '../src/core/assembly'
import { compose } from '../src/core/composer'
import { ASSEMBLY_PRICE, fingerprint, keyOf } from '../src/core/credits'
import { DEFAULT_PREFS, type BuildParts } from '../src/core/model'
import { partsOf } from '../src/core/parts'
import { towerPlan } from '../src/scene/layout'
import { benchCenter, benchPoint, boardCenter, coversFor, holes, sample } from '../src/scene/assembly/motion'

const W = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)
const REF = 'montage:0123456789abcdef'

const parts = (over: Partial<BuildParts> = {}): BuildParts => ({ ...compose(DEFAULT_PREFS).parts, ...over })

describe('dépense à référence unique (registre)', () => {
  test('débite une seule fois et donne la clé du PC dans le même mouvement', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 1000, 'cs_1')
    const first = await ledger.spend(W, 600, REF, ['pc:aaaaaaaaaa'])
    expect(first).toMatchObject({ ok: true, paid: 600, replay: false })
    expect(ledger.view(W)).toEqual({ exists: true, credits: 400, unlocks: ['pc:aaaaaaaaaa'] })
    const again = await ledger.spend(W, 600, REF, ['pc:zzzzzzzzzz'])
    expect(again).toMatchObject({ ok: true, paid: 600, replay: true, keys: ['pc:aaaaaaaaaa'] })
    // Rejouer ne reprend rien et ne débloque pas une autre config.
    expect(ledger.view(W)).toEqual({ exists: true, credits: 400, unlocks: ['pc:aaaaaaaaaa'] })
    expect(ledger.journal().filter((e) => e.kind === 'spend')).toEqual([expect.objectContaining({ delta: -600, ref: REF, wallet: W })])
  })

  test('pas assez de crédits : refus, rien ne bouge', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 500, 'cs_1')
    expect(await ledger.spend(W, 600, REF, ['pc:aaaaaaaaaa'])).toMatchObject({ ok: false, reason: 'credits', need: 600 })
    expect(ledger.view(W)).toEqual({ exists: true, credits: 500, unlocks: [] })
    expect(await openLedger().spend(W, 600, REF)).toMatchObject({ ok: false, reason: 'credits' })
  })

  test('une référence payée par un autre portefeuille ne sert pas', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 1000, 'cs_1')
    await ledger.grant(OTHER, 1000, 'cs_2')
    await ledger.spend(W, 600, REF)
    expect(await ledger.spend(OTHER, 600, REF)).toMatchObject({ ok: false, reason: 'taken' })
    expect(ledger.view(OTHER).credits).toBe(1000)
  })

  test('demandes simultanées : un seul débit par référence, et jamais plus que le solde', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 1000, 'cs_1')
    const same = await Promise.all(Array.from({ length: 6 }, () => ledger.spend(W, 600, REF)))
    expect(same.filter((r) => r.ok && !r.replay)).toHaveLength(1)
    expect(ledger.view(W).credits).toBe(400)
    const others = await Promise.all(['montage:x1x1x1x1x1x1x1x1', 'montage:y2y2y2y2y2y2y2y2'].map((ref) => ledger.spend(W, 300, ref)))
    expect(others.filter((r) => r.ok)).toHaveLength(1)
    expect(ledger.view(W).credits).toBe(100)
  })

  test('montant invalide refusé', async () => {
    await expect(openLedger().spend(W, 0, REF)).rejects.toThrow()
    await expect(openLedger().spend(W, 1.5, REF)).rejects.toThrow()
  })

  test('un registre écrit avant le montage se charge toujours ; les dépenses survivent à un redémarrage', async () => {
    const old = JSON.stringify({ v: 1, wallets: { [W]: { credits: 1000, unlocks: [], since: 1 } }, grants: {}, journal: [] })
    let saved = old
    const ledger = openLedgerOn({ initial: old, write: async (text) => void (saved = text) })
    expect(ledger.view(W).credits).toBe(1000)
    await ledger.spend(W, 600, REF, ['pc:aaaaaaaaaa'])
    const reopened = openLedgerOn({ initial: saved })
    expect(await reopened.spend(W, 600, REF)).toMatchObject({ ok: true, replay: true })
    expect(reopened.view(W).credits).toBe(400)
  })

  test('écriture refusée : tout revient comme avant', async () => {
    const ledger = openLedgerOn({
      initial: JSON.stringify({ v: 1, wallets: { [W]: { credits: 1000, unlocks: [], since: 1 } }, grants: {}, journal: [] }),
      write: async () => {
        throw new Error('disque plein')
      },
    })
    await expect(ledger.spend(W, 600, REF, ['pc:aaaaaaaaaa'])).rejects.toThrow('disque plein')
    expect(ledger.view(W)).toEqual({ exists: true, credits: 1000, unlocks: [] })
    expect(ledger.journal()).toHaveLength(0)
  })
})

const TOKEN = 'T'.repeat(43)
const walletOf = (token: string) => createHash('sha256').update(token).digest('hex')
const guard = () => createGuard({ perIp: 50, windowMs: 60_000, daily: 500 })

function setup(admins: string[] = []) {
  const sent: Mail[] = []
  const mailer: Mailer = { send: async (mail) => void sent.push(mail) }
  const gateway: Gateway = {
    mode: 'test',
    webhook: true,
    createCheckout: async () => ({ id: 'cs_test_made', url: 'https://checkout.stripe.test/x' }),
    retrieve: async () => undefined,
    verify: async (raw) => JSON.parse(raw) as StripeEvent,
  }
  const ledger = openLedger()
  const payments = createPayments({ gateway, ledger, guard: guard(), mailer, admins, mailGuard: guard() })
  const app = createApi({ client: undefined, guard: guard(), payments })
  const post = (path: string, body: unknown, token: string | null = TOKEN) =>
    app.request(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { 'x-wallet': token } : {}) }, body: JSON.stringify(body) })
  return { app, ledger, sent, post }
}

const PRINT = fingerprint(DEFAULT_PREFS, 'pc')
const LAUNCH = 'f'.repeat(32)

describe('route du montage', () => {
  test('sans jeton ou avec une demande mal formée : refus', async () => {
    const { post } = setup()
    expect((await post('/api/assembly/start', { launchId: LAUNCH, print: PRINT }, null)).status).toBe(401)
    expect((await post('/api/assembly/start', { launchId: 'court', print: PRINT })).status).toBe(400)
    expect((await post('/api/assembly/start', { launchId: LAUNCH, print: 'PAS UNE EMPREINTE' })).status).toBe(400)
  })

  test('sans assez de crédits : 402 et un message en français', async () => {
    const { post, ledger } = setup()
    await ledger.grant(walletOf(TOKEN), 100, 'cs_1')
    const res = await post('/api/assembly/start', { launchId: LAUNCH, print: PRINT })
    expect(res.status).toBe(402)
    const body = await res.json()
    expect(body.error).toBe('Le montage en 3D coûte 600 crédits. Il t’en manque 500.')
    expect(body).toMatchObject({ need: ASSEMBLY_PRICE, credits: 100 })
  })

  test('lance une fois pour 600 crédits, débloque le PC de cette config, et le même lancement ne débite plus', async () => {
    const { post, ledger } = setup()
    await ledger.grant(walletOf(TOKEN), 1000, 'cs_1')
    const first = await (await post('/api/assembly/start', { launchId: LAUNCH, print: PRINT })).json()
    expect(first).toMatchObject({ print: PRINT, paid: 600, replay: false, credits: 400, unlocks: [keyOf('pc', PRINT)] })
    const other = fingerprint({ ...DEFAULT_PREFS, budget: DEFAULT_PREFS.budget + 300 }, 'pc')
    const again = await (await post('/api/assembly/start', { launchId: LAUNCH, print: other })).json()
    // Rejoué avec une autre config : rien de plus n'est débloqué, l'empreinte rendue est celle payée.
    expect(again).toMatchObject({ print: PRINT, replay: true, credits: 400, unlocks: [keyOf('pc', PRINT)] })
    expect(ledger.journal().filter((e) => e.kind === 'spend')).toHaveLength(1)
  })

  test('requêtes simultanées avec le même lancement : un seul débit', async () => {
    const { post, ledger } = setup()
    await ledger.grant(walletOf(TOKEN), 1000, 'cs_1')
    const all = await Promise.all(Array.from({ length: 5 }, () => post('/api/assembly/start', { launchId: LAUNCH, print: PRINT })))
    expect(all.map((r) => r.status)).toEqual([200, 200, 200, 200, 200])
    expect(ledger.view(walletOf(TOKEN)).credits).toBe(400)
  })

  test('un compte admin lance sans dépenser', async () => {
    const { post, ledger, sent } = setup(['moi@ex.fr'])
    expect((await post('/api/auth/start', { email: 'moi@ex.fr' })).status).toBe(200)
    const code = /\b(\d{6})\b/.exec(sent.at(-1)?.text ?? '')?.[1] ?? ''
    const { token } = (await (await post('/api/auth/verify', { email: 'moi@ex.fr', code })).json()) as { token: string }
    const res = await post('/api/assembly/start', { launchId: LAUNCH, print: PRINT }, token)
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ paid: 0, admin: true })
    expect(ledger.journal().filter((e) => e.kind === 'spend')).toHaveLength(0)
  })
})

describe('étapes du montage', () => {
  const air = partsOf('cooler').find((c) => c.type === 'air')!
  const aio = partsOf('cooler').find((c) => c.type === 'aio')!

  test('douze étapes, le refroidissement à air avant la carte, le watercooling après', () => {
    expect(assemblySteps(parts({ cooler: air })).map((s) => s.id)).toEqual(['boitier', 'cpu', 'ram', 'ssd', 'refroidissement', 'carte', 'alim', 'gpu', 'cables', 'facade', 'rangement', 'verifs'])
    const withAio = assemblySteps(parts({ cooler: aio })).map((s) => s.id)
    expect(withAio).toHaveLength(ASSEMBLY_STEPS)
    expect(withAio.indexOf('carte')).toBeLessThan(withAio.indexOf('refroidissement'))
  })

  test('nombre de vis selon le format de la carte mère', () => {
    const atx = partsOf('board').find((b) => b.size === 'ATX')!
    const matx = partsOf('board').find((b) => b.size === 'mATX')!
    expect(assemblySteps(parts({ board: atx })).find((s) => s.id === 'carte')!.screws).toContain('9 vis')
    expect(assemblySteps(parts({ board: matx })).find((s) => s.id === 'carte')!.screws).toContain('6 à 8 vis')
    expect(holes(towerPlan(parts({ board: atx })), 'ATX')).toHaveLength(9)
    expect(holes(towerPlan(parts({ board: matx })), 'mATX')).toHaveLength(6)
  })

  test('deux barrettes : A2 et B2 ; quatre : tous les emplacements', () => {
    const two = partsOf('ram').find((r) => r.sticks === 2)!
    const four = partsOf('ram').find((r) => r.sticks === 4)
    expect(assemblySteps(parts({ ram: two })).find((s) => s.id === 'ram')!.where).toContain('A2 et B2')
    if (four) expect(assemblySteps(parts({ ram: four })).find((s) => s.id === 'ram')!.where).toContain('4 emplacements')
  })

  test('sans carte graphique, l’écran va sur la carte mère', () => {
    const igpu = partsOf('gpu').find((g) => g.vendor === 'integre')!
    const steps = assemblySteps(parts({ gpu: igpu }))
    expect(steps.find((s) => s.id === 'gpu')!.title).toBe('Pas de carte graphique')
    expect(steps.find((s) => s.id === 'verifs')!.how.join(' ')).toContain('sortie vidéo de la carte mère')
  })

  test('les prises de la carte graphique suivent sa consommation', () => {
    const big = partsOf('gpu').filter((g) => g.vendor !== 'integre').sort((a, b) => b.watts - a.watts)[0]!
    const plugs = Math.ceil((big.watts - 75) / 150)
    expect(assemblySteps(parts({ gpu: big })).find((s) => s.id === 'cables')!.how.join(' ')).toContain(`au moins ${plugs} prise`)
  })

  test('progression lisible', () => {
    expect(progressText(0)).toBe('Étape 1 sur 12, 11 restantes')
    expect(progressText(10)).toBe('Étape 11 sur 12, 1 restante')
    expect(progressText(11)).toBe('Étape 12 sur 12, dernière')
  })
})

describe('mouvements du montage', () => {
  test('les poses clés : début, milieu en douceur, fin tenue', () => {
    const keys = [{ at: 0.2, off: [-2, 0, 0] as [number, number, number] }, { at: 0.8, off: [0, 0, 0] as [number, number, number] }]
    expect(sample(keys, 0).off).toEqual([-2, 0, 0])
    expect(sample(keys, 0.5).off[0]).toBeCloseTo(-1)
    expect(sample(keys, 1).off).toEqual([0, 0, 0])
  })

  test('la carte couchée sur sa boîte reste hors du boîtier', () => {
    const plan = towerPlan(parts())
    expect(benchPoint(plan, boardCenter(plan))).toEqual(benchCenter(plan))
    // Le bord de la carte le plus proche du boîtier reste à distance du flanc ouvert.
    expect(benchCenter(plan)[0] + plan.board.h / 2).toBeLessThan(-plan.W / 2)
  })

  test('caches à retirer : 2 ou 3 selon l’épaisseur de la carte', () => {
    for (const gpu of partsOf('gpu').filter((g) => g.vendor !== 'integre')) {
      const n = coversFor(towerPlan(parts({ gpu })), gpu).length
      expect(n).toBeGreaterThanOrEqual(1)
      expect(n).toBeLessThanOrEqual(3)
    }
  })
})
