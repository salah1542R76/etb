import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'
import { paymentsFromEnv } from '../server/setup'

const dirs: string[] = []
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true })
})

const run = (env: Record<string, string>) => {
  const warnings: string[] = []
  const payments = paymentsFromEnv(env, (m) => warnings.push(m))
  return { payments, warnings }
}

const SELLER = { RESEND_API_KEY: 're_x', CONTACT_EMAIL: 'contact@etabli.example' }

describe('réglage du paiement par les variables d’environnement', () => {
  test('sans clé Stripe, pas de paiement : le site reste ouvert', () => {
    expect(run({}).payments).toBeUndefined()
    expect(run({ STRIPE_SECRET_KEY: '   ' }).payments).toBeUndefined()
  })

  test('une clé publique collée à la place de la clé secrète est refusée avec un message clair', () => {
    expect(() => run({ STRIPE_SECRET_KEY: 'pk_test_abc123' })).toThrow(/publique/)
  })

  test.each(['abc', 'sk_abc', 'sk_test_', 'sk_test_a b', 'whsec_abc'])('une clé qui ne ressemble pas à Stripe (%s) est refusée', (key) => {
    expect(() => run({ STRIPE_SECRET_KEY: key })).toThrow(/ressemble pas/)
  })

  test('une clé de test sans secret de webhook marche et prévient', () => {
    const { payments, warnings } = run({ STRIPE_SECRET_KEY: 'sk_test_abc123', DATA_DIR: join(tmpdir(), 'etabli-env-x') })
    expect(payments?.mode).toBe('test')
    expect(warnings.some((w) => w.includes('STRIPE_WEBHOOK_SECRET'))).toBe(true)
    expect(warnings.some((w) => w.includes('PUBLIC_URL'))).toBe(false)
  })

  test('une clé restreinte est acceptée', () => {
    expect(run({ STRIPE_SECRET_KEY: 'rk_test_abc123', STRIPE_WEBHOOK_SECRET: 'whsec_x' }).payments?.mode).toBe('test')
  })

  test('une clé réelle sans secret de webhook ou sans adresse publique empêche de démarrer', () => {
    expect(() => run({ STRIPE_SECRET_KEY: 'sk_live_abc123', PUBLIC_URL: 'https://etabli.example' })).toThrow(/STRIPE_WEBHOOK_SECRET/)
    expect(() => run({ STRIPE_SECRET_KEY: 'sk_live_abc123', STRIPE_WEBHOOK_SECRET: 'whsec_x' })).toThrow(/PUBLIC_URL/)
  })

  test('une clé réelle sans moyen de se rétracter empêche de démarrer', () => {
    const live = { STRIPE_SECRET_KEY: 'sk_live_abc123', STRIPE_WEBHOOK_SECRET: 'whsec_x', PUBLIC_URL: 'https://etabli.example' }
    expect(() => run({ ...live, RESEND_API_KEY: 're_x' })).toThrow(/CONTACT_EMAIL/)
    expect(() => run({ ...live, CONTACT_EMAIL: 'contact@etabli.example' })).toThrow(/RESEND_API_KEY/)
  })

  test('une clé réelle sans dossier de données prévient', () => {
    const { payments, warnings } = run({ STRIPE_SECRET_KEY: 'sk_live_abc123', STRIPE_WEBHOOK_SECRET: 'whsec_x', PUBLIC_URL: 'https://etabli.example', ...SELLER })
    expect(payments?.mode).toBe('live')
    expect(warnings.some((w) => w.includes('DATA_DIR'))).toBe(true)
  })

  test('une clé réelle bien réglée ne prévient de rien', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'etabli-env-'))
    dirs.push(dir)
    const { warnings } = run({ STRIPE_SECRET_KEY: 'sk_live_abc123', STRIPE_WEBHOOK_SECRET: 'whsec_x', PUBLIC_URL: 'https://etabli.example', DATA_DIR: dir, ...SELLER })
    expect(warnings).toEqual([])
  })

  test('le registre est lu dans DATA_DIR : un fichier abîmé empêche de démarrer', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'etabli-env-'))
    dirs.push(dir)
    await writeFile(join(dir, 'ledger.json'), '{pas du json')
    expect(() => run({ STRIPE_SECRET_KEY: 'sk_test_abc123', STRIPE_WEBHOOK_SECRET: 'whsec_x', DATA_DIR: dir })).toThrow(/illisible/)
  })
})
