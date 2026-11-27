import { describe, expect, test } from 'vitest'
import { openLedgerOn } from '../server/ledger-core'
import { ASSEMBLY_PRICE, fingerprint, keyOf } from '../src/core/credits'
import { DEFAULT_PREFS, type Prefs } from '../src/core/model'
import { REFERRAL } from '../src/core/referral'

// Valeurs calculées avec src/core/credits.ts et DEFAULT_PREFS de 5e06993 (avant la vague 1) : des clés déjà payées.
const BASE_CUSTOM: Partial<Prefs> = { budget: 2200, gearBudget: 1500, usage: 'stream', resolution: '4k', gpuBrand: 'nvidia', color: 'blanc', rgb: 'oui', quiet: true, minRam: 32, stores: ['leboncoin', 'amazon'] }
const BASE_PRINTS = {
  default: { pc: '2b7qp2lf620', peripheriques: '1tuto4ict64', confort: '1tuto4ict64' },
  custom: { pc: '2d3oti8875q', peripheriques: '203e7saf8q2', confort: '203e7saf8q2' },
}

describe('empreintes de déblocage après la vague 1', () => {
  test('identiques à celles d’avant quand les nouveaux réglages sont à leur valeur par défaut', () => {
    const cases = { default: DEFAULT_PREFS, custom: { ...DEFAULT_PREFS, ...BASE_CUSTOM } }
    for (const [name, prefs] of Object.entries(cases) as [keyof typeof BASE_PRINTS, Prefs][])
      for (const section of ['pc', 'peripheriques', 'confort'] as const) expect(fingerprint(prefs, section)).toBe(BASE_PRINTS[name][section])
  })

  test('un style choisi sans esthétique prioritaire, des pièces à soi vides ou un ancien état sans `owned` ne changent rien', () => {
    const { owned: _dropped, ...old } = { ...DEFAULT_PREFS, ...BASE_CUSTOM }
    const variants: Prefs[] = [{ ...DEFAULT_PREFS, ...BASE_CUSTOM, style: 'premium' }, { ...DEFAULT_PREFS, ...BASE_CUSTOM, owned: {}, screen: {} }, old as Prefs]
    for (const prefs of variants) expect(fingerprint(prefs, 'pc')).toBe(BASE_PRINTS.custom.pc)
  })

  test('esthétique et pièces à soi ensemble : une empreinte à part, stable', () => {
    const both: Prefs = { ...DEFAULT_PREFS, aesthetic: true, style: 'blanc', owned: { gpu: 'x-ma-carte' } }
    const prints = new Set([fingerprint(both, 'pc'), fingerprint({ ...both, owned: {} }, 'pc'), fingerprint({ ...both, aesthetic: false }, 'pc'), BASE_PRINTS.default.pc])
    expect(prints.size).toBe(4)
    expect(fingerprint({ ...both }, 'pc')).toBe(fingerprint(both, 'pc'))
  })
})

describe('montage et parrainage dans le même registre', () => {
  async function scene() {
    let t = 1_000_000
    const ledger = openLedgerOn({}, () => t++)
    const parent = await ledger.login('parrain@ex.fr', 'tok-parrain')
    const { code } = await ledger.referral('parrain@ex.fr')
    const child = await ledger.login('filleul@ex.fr', 'tok-filleul', undefined, { invite: code })
    expect(child.referral).toBe('ok')
    return { ledger, parent: parent.wallet, child: child.wallet }
  }

  test('dépense une fois, récompense une fois, le remboursement reprend la récompense sans rejouer le montage', async () => {
    const { ledger, parent, child } = await scene()
    expect(await ledger.grant(child, 1000, 'cs_1', 'pi_1')).toBe(true)
    expect(ledger.view(child).credits).toBe(1000 + REFERRAL.referee)
    expect(ledger.view(parent).credits).toBe(REFERRAL.referrer)
    // Un deuxième achat ne récompense plus.
    expect(await ledger.grant(child, 1000, 'cs_2', 'pi_2')).toBe(true)
    expect(ledger.view(parent).credits).toBe(REFERRAL.referrer)
    expect(ledger.view(child).credits).toBe(2000 + REFERRAL.referee)

    const key = keyOf('pc', BASE_PRINTS.default.pc)
    const first = await ledger.spend(child, ASSEMBLY_PRICE, 'montage:L1', [key])
    expect(first).toMatchObject({ ok: true, replay: false, paid: ASSEMBLY_PRICE })
    const again = await ledger.spend(child, ASSEMBLY_PRICE, 'montage:L1', [key])
    expect(again).toMatchObject({ ok: true, replay: true, paid: ASSEMBLY_PRICE })
    const afterSpend = 2000 + REFERRAL.referee - ASSEMBLY_PRICE
    expect(ledger.view(child).credits).toBe(afterSpend)
    expect(ledger.view(child).unlocks).toEqual([key])
    // Le parrain ne peut pas utiliser le lancement du filleul.
    expect(await ledger.spend(parent, ASSEMBLY_PRICE, 'montage:L1', [key])).toMatchObject({ ok: false, reason: 'taken' })

    // Remboursement du premier achat (celui qui a déclenché la récompense).
    const removed = await ledger.revoke('pi_1')
    expect(removed).toBe(1000)
    expect(ledger.view(parent).credits).toBe(0)
    expect(ledger.view(child).credits).toBe(afterSpend - 1000 - REFERRAL.referee)
    // Le montage déjà payé reste payé et débloqué : rien n'est rendu ni redébité.
    expect(ledger.view(child).unlocks).toEqual([key])
    expect(await ledger.spend(child, ASSEMBLY_PRICE, 'montage:L1', [key])).toMatchObject({ ok: true, replay: true })
    expect(ledger.view(child).credits).toBe(afterSpend - 1000 - REFERRAL.referee)
    // Rejouer le remboursement ne reprend rien de plus.
    expect(await ledger.revoke('pi_1')).toBe(0)
    expect((await ledger.referral('parrain@ex.fr')).rewards[0]).toMatchObject({ state: 'revoked', credits: 0 })

    // Le registre relu garde montage et parrainage.
    const reopened = openLedgerOn({ initial: await ledger.snapshot() })
    expect(reopened.view(child)).toEqual(ledger.view(child))
    expect(await reopened.spend(child, ASSEMBLY_PRICE, 'montage:L1', [key])).toMatchObject({ ok: true, replay: true })
    expect((await reopened.referral('filleul@ex.fr')).mine).toBe('revoked')
  })
})

describe('registre écrit avant la vague 1', () => {
  // Format exact de 5e06993 : ni `spends` ni `referral`.
  const OLD = JSON.stringify({
    v: 1,
    wallets: { w1: { credits: 1500, unlocks: ['pc:2b7qp2lf620'], since: 1 } },
    grants: { cs_old: { wallet: 'w1', credits: 2000, pi: 'pi_old' } },
    journal: [
      { at: 1, wallet: 'w1', kind: 'grant', delta: 2000, ref: 'cs_old' },
      { at: 2, wallet: 'w1', kind: 'spend', delta: -500, ref: 'pc:2b7qp2lf620' },
    ],
    voided: [],
    accounts: { 'ancien@ex.fr': { wallet: 'w1', since: 1 } },
    sessions: { h1: { email: 'ancien@ex.fr', at: Date.now() } },
    merged: {},
  })

  test('se charge, garde crédits et clés, puis accepte montage et parrainage', async () => {
    const ledger = openLedgerOn({ initial: OLD })
    expect(ledger.view('w1')).toEqual({ exists: true, credits: 1500, unlocks: ['pc:2b7qp2lf620'] })
    expect(ledger.session('h1')).toEqual({ email: 'ancien@ex.fr', wallet: 'w1' })
    expect(await ledger.spend('w1', ASSEMBLY_PRICE, 'montage:old', [])).toMatchObject({ ok: true, replay: false })
    expect((await ledger.referral('ancien@ex.fr')).invited).toBe(0)
    const saved = JSON.parse(await ledger.snapshot())
    expect(Object.keys(saved.spends)).toEqual(['montage:old'])
    expect(saved.referral.codes['ancien@ex.fr']).toBeDefined()
    // Un ancien remboursement continue de marcher.
    expect(await ledger.revoke('pi_old')).toBe(900)
  })
})
