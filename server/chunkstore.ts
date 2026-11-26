/**
 * Le registre des crédits sur le stockage d'un Durable Object Cloudflare.
 * Une valeur ne peut pas dépasser 2 Mo : on découpe le texte en morceaux écrits tous ensemble, en une seule
 * opération qui réussit en entier ou pas du tout. `name` distingue les registres (test et réel).
 */

/** Ce qu'on utilise du stockage d'un Durable Object (`ctx.storage`). */
export interface ChunkStorage {
  get(keys: string[]): Promise<Map<string, unknown>>
  put(entries: Record<string, unknown>): Promise<void>
  delete(keys: string[]): Promise<number>
}

const CHUNK = 100_000
/** Un `put` accepte 128 clés au plus, dont celle du nombre de morceaux. */
const MAX_CHUNKS = 120

const countKey = (name: string) => `${name}:n`
const keyOf = (name: string, i: number) => `${name}:${i}`

export async function readChunks(storage: ChunkStorage, name = 'ledger'): Promise<string | undefined> {
  const count = (await storage.get([countKey(name)])).get(countKey(name))
  if (count === undefined) return undefined
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > MAX_CHUNKS) throw new Error(`Nombre de morceaux du registre invalide (${String(count)}).`)
  const keys = Array.from({ length: count }, (_, i) => keyOf(name, i))
  const found = await storage.get(keys)
  return keys
    .map((key) => {
      const part = found.get(key)
      // Un registre recollé avec un trou effacerait des crédits : on refuse de le lire.
      if (typeof part !== 'string') throw new Error(`Il manque un morceau du registre (${key}).`)
      return part
    })
    .join('')
}

export async function writeChunks(storage: ChunkStorage, text: string, size: number = CHUNK, name = 'ledger'): Promise<void> {
  const count = Math.max(1, Math.ceil(text.length / size))
  if (count > MAX_CHUNKS) throw new Error(`Le registre est trop gros pour le stockage (${count} morceaux, ${MAX_CHUNKS} au plus).`)
  const before = (await storage.get([countKey(name)])).get(countKey(name))
  const entries: Record<string, unknown> = { [countKey(name)]: count }
  for (let i = 0; i < count; i++) entries[keyOf(name, i)] = text.slice(i * size, (i + 1) * size)
  await storage.put(entries)
  // Le nouveau registre est déjà en place : effacer les vieux morceaux en trop est sans risque.
  if (typeof before === 'number' && before > count) await storage.delete(Array.from({ length: before - count }, (_, i) => keyOf(name, count + i)))
}
