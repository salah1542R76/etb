import { describe, expect, test } from 'vitest'
import { readChunks, writeChunks, type ChunkStorage } from '../server/chunkstore'

/** Un faux stockage Durable Object : un dictionnaire, avec `put` qui peut échouer. */
function fakeStorage() {
  const data = new Map<string, unknown>()
  const state = { failNextPut: false }
  const storage: ChunkStorage = {
    get: async (keys) => new Map(keys.flatMap((k) => (data.has(k) ? [[k, data.get(k)] as const] : []))),
    put: async (entries) => {
      if (state.failNextPut) {
        state.failNextPut = false
        throw new Error('disque plein')
      }
      for (const [k, v] of Object.entries(entries)) data.set(k, v)
    },
    delete: async (keys) => keys.filter((k) => data.delete(k)).length,
  }
  return { storage, data, state }
}

describe('registre découpé en morceaux (stockage Cloudflare)', () => {
  test('rien d’écrit : rien à lire', async () => {
    expect(await readChunks(fakeStorage().storage)).toBeUndefined()
  })

  test('un petit registre ressort tel qu’il est entré', async () => {
    const { storage } = fakeStorage()
    await writeChunks(storage, '{"v":1}')
    expect(await readChunks(storage)).toBe('{"v":1}')
  })

  test('un grand registre est découpé et se recolle à l’identique', async () => {
    const { storage, data } = fakeStorage()
    const text = 'é'.repeat(25_000) + 'fin'
    await writeChunks(storage, text, 10_000)
    expect(data.get('ledger:n')).toBe(3)
    expect(await readChunks(storage)).toBe(text)
  })

  test('un registre qui rétrécit ne laisse pas de vieux morceaux derrière lui', async () => {
    const { storage, data } = fakeStorage()
    await writeChunks(storage, 'a'.repeat(35_000), 10_000)
    expect(data.has('ledger:3')).toBe(true)
    await writeChunks(storage, 'b'.repeat(5_000), 10_000)
    expect(data.has('ledger:1')).toBe(false)
    expect(data.has('ledger:3')).toBe(false)
    expect(await readChunks(storage)).toBe('b'.repeat(5_000))
  })

  test('une écriture qui échoue laisse l’ancien registre intact', async () => {
    const { storage, state } = fakeStorage()
    await writeChunks(storage, 'ancien', 10)
    state.failNextPut = true
    await expect(writeChunks(storage, 'nouveau plus long que dix', 10)).rejects.toThrow('disque plein')
    expect(await readChunks(storage)).toBe('ancien')
  })

  test('un morceau manquant fait refuser la lecture plutôt que repartir d’un registre tronqué', async () => {
    const { storage, data } = fakeStorage()
    await writeChunks(storage, 'x'.repeat(30), 10)
    data.delete('ledger:1')
    await expect(readChunks(storage)).rejects.toThrow(/morceau/)
  })

  test('un registre trop gros pour le stockage est refusé sans rien écrire', async () => {
    const { storage, data } = fakeStorage()
    await expect(writeChunks(storage, 'z'.repeat(121), 1)).rejects.toThrow(/trop gros/)
    expect(data.size).toBe(0)
  })
})
