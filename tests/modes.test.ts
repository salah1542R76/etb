import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { createApi } from '../server/api'
import { ledgerName } from '../server/assemble'
import { readChunks, writeChunks, type ChunkStorage } from '../server/chunkstore'
import { createGuard } from '../server/guard'
import { openLedger } from '../server/ledger'
import { paymentsFromEnv } from '../server/setup'

const TOKEN = 'T'.repeat(43)
const WALLET = createHash('sha256').update(TOKEN).digest('hex')

function memory(): ChunkStorage {
  const data = new Map<string, unknown>()
  return {
    get: async (keys) => new Map(keys.flatMap((k) => (data.has(k) ? [[k, data.get(k)] as const] : []))),
    put: async (entries) => void Object.entries(entries).forEach(([k, v]) => data.set(k, v)),
    delete: async (keys) => keys.filter((k) => data.delete(k)).length,
  }
}

describe('les crédits de test ne passent jamais en réel', () => {
  test('chaque mode Stripe a son registre ; le mode test garde l’ancien nom', () => {
    expect(ledgerName({ STRIPE_SECRET_KEY: 'sk_test_abc' })).toBe('ledger')
    expect(ledgerName({ STRIPE_SECRET_KEY: 'sk_live_abc' })).toBe('ledger-live')
    expect(ledgerName({ STRIPE_SECRET_KEY: '  rk_live_abc ' })).toBe('ledger-live')
    expect(ledgerName({})).toBe('ledger')
  })

  test('sur le stockage Cloudflare, les deux registres ne se mélangent pas', async () => {
    const storage = memory()
    await writeChunks(storage, 'registre de test', 5)
    expect(await readChunks(storage, 'ledger-live')).toBeUndefined()
    await writeChunks(storage, 'réel', 5, 'ledger-live')
    expect(await readChunks(storage, 'ledger-live')).toBe('réel')
    expect(await readChunks(storage)).toBe('registre de test')
  })

  test('en passant à une clé réelle, un portefeuille crédité en test est vide', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'etabli-modes-'))
    try {
      await openLedger(join(dir, 'ledger.json')).grant(WALLET, 1000, 'cs_test_1')
      const credits = async (key: string) => {
        const payments = paymentsFromEnv({ STRIPE_SECRET_KEY: key, STRIPE_WEBHOOK_SECRET: 'whsec_x', PUBLIC_URL: 'https://ex.fr', RESEND_API_KEY: 're_x', CONTACT_EMAIL: 'c@ex.fr', DATA_DIR: dir }, () => {})!
        const app = createApi({ client: undefined, guard: createGuard({ perIp: 5, windowMs: 1000, daily: 50 }), payments })
        return ((await (await app.request('/api/wallet', { headers: { 'x-wallet': TOKEN } })).json()) as { credits: number }).credits
      }
      expect(await credits('sk_test_abc123')).toBe(1000)
      expect(await credits('sk_live_abc123')).toBe(0)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})
