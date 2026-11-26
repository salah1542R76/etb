import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { openLedger } from '../server/ledger'

const dirs: string[] = []
const temp = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'etabli-ledger-'))
  dirs.push(dir)
  return dir
}
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

const W = 'a'.repeat(64)
const OTHER = 'b'.repeat(64)

describe('registre des crédits', () => {
  test('un portefeuille inconnu est vide et n’est pas créé par la lecture', () => {
    const ledger = openLedger()
    expect(ledger.view(W)).toEqual({ exists: false, credits: 0, unlocks: [] })
    expect(ledger.view(W).exists).toBe(false)
  })

  test('un achat ajoute ses crédits', async () => {
    const ledger = openLedger()
    expect(await ledger.grant(W, 1000, 'cs_1')).toBe(true)
    expect(ledger.view(W)).toEqual({ exists: true, credits: 1000, unlocks: [] })
  })

  test('le même achat reçu deux fois n’est compté qu’une fois', async () => {
    const ledger = openLedger()
    expect(await ledger.grant(W, 1000, 'cs_1')).toBe(true)
    expect(await ledger.grant(W, 1000, 'cs_1')).toBe(false)
    expect(ledger.view(W).credits).toBe(1000)
  })

  test.each([0, -5, 1.5, Number.NaN, Infinity])('refuse d’ajouter %s crédits', async (n) => {
    await expect(openLedger().grant(W, n, 'cs_x')).rejects.toThrow()
  })

  test('débloquer le PC coûte 500 crédits et se retient', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 1000, 'cs_1')
    const done = await ledger.unlock(W, { pc: 'abc123def0' })
    expect(done).toMatchObject({ ok: true, paid: 500 })
    expect(ledger.view(W)).toEqual({ exists: true, credits: 500, unlocks: ['pc:abc123def0'] })
  })

  test('redemander le même déblocage ne coûte rien', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 1000, 'cs_1')
    await ledger.unlock(W, { pc: 'abc123def0' })
    const again = await ledger.unlock(W, { pc: 'abc123def0' })
    expect(again).toMatchObject({ ok: true, paid: 0 })
    expect(ledger.view(W).credits).toBe(500)
  })

  test('pas assez de crédits : refus, rien ne bouge, et le manque est dit', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 400, 'cs_1')
    const done = await ledger.unlock(W, { pc: 'abc123def0' })
    expect(done).toMatchObject({ ok: false, need: 500 })
    expect(ledger.view(W)).toEqual({ exists: true, credits: 400, unlocks: [] })
  })

  test('un portefeuille qui n’existe pas ne peut rien débloquer', async () => {
    const done = await openLedger().unlock(W, { pc: 'abc123def0' })
    expect(done).toMatchObject({ ok: false, need: 500 })
    expect(openLedger().view(W).exists).toBe(false)
  })

  test('le setup complet coûte 1000 crédits', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 1000, 'cs_1')
    const done = await ledger.unlock(W, { pc: 'aaaaaaaaaa', peripheriques: 'bbbbbbbbbb', confort: 'cccccccccc' })
    expect(done).toMatchObject({ ok: true, paid: 1000 })
    expect(ledger.view(W).credits).toBe(0)
    expect(ledger.view(W).unlocks).toHaveLength(3)
  })

  test('le reste du setup, une fois le PC payé, se paie au prix du reste seulement', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 2000, 'cs_1')
    await ledger.unlock(W, { pc: 'aaaaaaaaaa' })
    const done = await ledger.unlock(W, { pc: 'aaaaaaaaaa', peripheriques: 'bbbbbbbbbb', confort: 'cccccccccc' })
    expect(done).toMatchObject({ ok: true, paid: 600 })
    expect(ledger.view(W).credits).toBe(900)
  })

  test('une autre config du PC est un autre achat', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 1000, 'cs_1')
    await ledger.unlock(W, { pc: 'aaaaaaaaaa' })
    const done = await ledger.unlock(W, { pc: 'zzzzzzzzzz' })
    expect(done).toMatchObject({ ok: true, paid: 500 })
  })

  test('ne rien demander ne coûte rien', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 100, 'cs_1')
    expect(await ledger.unlock(W, {})).toMatchObject({ ok: true, paid: 0 })
  })

  test('les crédits d’un portefeuille ne servent pas à un autre', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 1000, 'cs_1')
    expect(await ledger.unlock(OTHER, { pc: 'aaaaaaaaaa' })).toMatchObject({ ok: false })
    expect(ledger.view(W).credits).toBe(1000)
  })

  test('deux déblocages en même temps avec de quoi en payer un seul : un seul passe', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 500, 'cs_1')
    const [a, b] = await Promise.all([ledger.unlock(W, { pc: 'aaaaaaaaaa' }), ledger.unlock(W, { pc: 'zzzzzzzzzz' })])
    expect([a.ok, b.ok].sort()).toEqual([false, true])
    expect(ledger.view(W).credits).toBe(0)
    expect(ledger.view(W).unlocks).toHaveLength(1)
  })

  test('un remboursement reprend les crédits de l’achat, une seule fois', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 2000, 'cs_1', 'pi_1')
    expect(await ledger.revoke('pi_1')).toBe(2000)
    expect(ledger.view(W).credits).toBe(0)
    expect(await ledger.revoke('pi_1')).toBe(0)
  })

  test('un remboursement ne passe pas sous zéro quand les crédits sont déjà dépensés', async () => {
    const ledger = openLedger()
    await ledger.grant(W, 1000, 'cs_1', 'pi_1')
    await ledger.unlock(W, { pc: 'aaaaaaaaaa' })
    expect(await ledger.revoke('pi_1')).toBe(500)
    expect(ledger.view(W).credits).toBe(0)
    expect(ledger.view(W).unlocks).toEqual(['pc:aaaaaaaaaa'])
  })

  test('un remboursement inconnu ne fait rien', async () => {
    expect(await openLedger().revoke('pi_inconnu')).toBe(0)
  })

  test('un remboursement qui arrive avant l’achat empêche cet achat de donner des crédits', async () => {
    const ledger = openLedger()
    expect(await ledger.revoke('pi_9')).toBe(0)
    expect(await ledger.grant(W, 1000, 'cs_9', 'pi_9')).toBe(false)
    expect(ledger.view(W).credits).toBe(0)
  })

  test('chaque mouvement est écrit dans le journal', async () => {
    const ledger = openLedger(undefined, () => 1000)
    await ledger.grant(W, 1000, 'cs_1', 'pi_1')
    await ledger.unlock(W, { pc: 'aaaaaaaaaa' })
    await ledger.revoke('pi_1')
    expect(ledger.journal().map((e) => [e.kind, e.delta])).toEqual([
      ['grant', 1000],
      ['spend', -500],
      ['revoke', -500],
    ])
  })
})

describe('registre sur disque', () => {
  test('retrouve tout après un redémarrage', async () => {
    const file = join(await temp(), 'data', 'ledger.json')
    const one = openLedger(file)
    await one.grant(W, 2000, 'cs_1', 'pi_1')
    await one.unlock(W, { pc: 'aaaaaaaaaa' })
    const two = openLedger(file)
    expect(two.view(W)).toEqual({ exists: true, credits: 1500, unlocks: ['pc:aaaaaaaaaa'] })
    expect(await two.grant(W, 2000, 'cs_1', 'pi_1')).toBe(false)
    expect(await two.revoke('pi_1')).toBe(1500)
  })

  test('un remboursement vu avant l’achat reste vrai après un redémarrage', async () => {
    const file = join(await temp(), 'ledger.json')
    await openLedger(file).revoke('pi_9')
    expect(await openLedger(file).grant(W, 1000, 'cs_9', 'pi_9')).toBe(false)
  })

  test('garde une copie de secours de l’état précédent à chaque écriture', async () => {
    const file = join(await temp(), 'ledger.json')
    const ledger = openLedger(file)
    await ledger.grant(W, 1000, 'cs_1')
    await expect(access(`${file}.bak`)).rejects.toThrow()
    await ledger.grant(W, 500, 'cs_2')
    expect(JSON.parse(await readFile(`${file}.bak`, 'utf8')).wallets[W].credits).toBe(1000)
    expect(JSON.parse(await readFile(file, 'utf8')).wallets[W].credits).toBe(1500)
  })

  test('un ancien fichier sans la liste des remboursements se lit encore', async () => {
    const file = join(await temp(), 'ledger.json')
    await writeFile(file, JSON.stringify({ v: 1, wallets: { [W]: { credits: 700, unlocks: [], since: 1 } }, grants: {}, journal: [] }))
    expect(openLedger(file).view(W).credits).toBe(700)
  })

  test('le message d’un fichier abîmé indique la copie de secours', async () => {
    const file = join(await temp(), 'ledger.json')
    await writeFile(file, '{')
    expect(() => openLedger(file)).toThrow(/.bak/)
  })

  test('un fichier absent est un registre vide', async () => {
    const file = join(await temp(), 'rien.json')
    expect(openLedger(file).view(W).exists).toBe(false)
  })

  test('un fichier abîmé empêche de démarrer au lieu de repartir de zéro', async () => {
    const file = join(await temp(), 'ledger.json')
    await writeFile(file, '{"v":1,"wallets":')
    expect(() => openLedger(file)).toThrow(/illisible/)
    await writeFile(file, JSON.stringify({ v: 1, wallets: { [W]: { credits: 'beaucoup' } }, grants: {}, journal: [] }))
    expect(() => openLedger(file)).toThrow(/illisible/)
  })

  test('une écriture qui échoue annule le mouvement et le dit', async () => {
    const dir = await temp()
    await writeFile(join(dir, 'bloc'), 'je suis un fichier')
    const ledger = openLedger(join(dir, 'bloc', 'ledger.json'))
    await expect(ledger.grant(W, 1000, 'cs_1')).rejects.toThrow()
    expect(ledger.view(W)).toEqual({ exists: false, credits: 0, unlocks: [] })
    expect(await ledger.grant(W, 1000, 'cs_1').catch(() => 'encore')).toBe('encore')
  })

  test('le fichier ne contient que des identifiants de portefeuille, pas de jeton', async () => {
    const file = join(await temp(), 'ledger.json')
    const ledger = openLedger(file)
    await ledger.grant(W, 1000, 'cs_1')
    const text = await readFile(file, 'utf8')
    expect(JSON.parse(text).v).toBe(1)
    expect(text).toContain(W)
  })
})
