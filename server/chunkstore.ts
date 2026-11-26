/**
 * Le registre des crédits sur le stockage d'un Durable Object Cloudflare.
 * Une valeur ne peut pas dépasser 2 Mo : on découpe le texte en morceaux écrits tous ensemble, en une seule
 * opération qui réussit en entier ou pas du tout.
 */

/** Ce qu'on utilise du stockage d'un Durable Object (`ctx.storage`). */
export interface ChunkStorage {
  get(keys: string[]): Promise<Map<string, unknown>>
  put(entries: Record<string, unknown>): Promise<void>
  delete(keys: string[]): Promise<number>
}

const COUNT = 'ledger:n'
const CHUNK = 100_000
/** Un `put` accepte 128 clés au plus, dont celle du nombre de morceaux. */
const MAX_CHUNKS = 120

const keyOf = (i: number) => `ledger:${i}`

export async function readChunks(storage: ChunkStorage): Promise<string | undefined> {
  const count = (await storage.get([COUNT])).get(COUNT)
  if (count === undefined) return undefined
  if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > MAX_CHUNKS) throw new Error(`Nombre de morceaux du registre invalide (${String(count)}).`)
  const keys = Array.from({ length: count }, (_, i) => keyOf(i))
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

export async function writeChunks(storage: ChunkStorage, text: string, size: number = CHUNK): Promise<void> {
  const count = Math.max(1, Math.ceil(text.length / size))
  if (count > MAX_CHUNKS) throw new Error(`Le registre est trop gros pour le stockage (${count} morceaux, ${MAX_CHUNKS} au plus).`)
  const before = (await storage.get([COUNT])).get(COUNT)
  const entries: Record<string, unknown> = { [COUNT]: count }
  for (let i = 0; i < count; i++) entries[keyOf(i)] = text.slice(i * size, (i + 1) * size)
  await storage.put(entries)
  // Le nouveau registre est déjà en place : effacer les vieux morceaux en trop est sans risque.
  if (typeof before === 'number' && before > count) await storage.delete(Array.from({ length: before - count }, (_, i) => keyOf(count + i)))
}
