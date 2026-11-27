import { readFileSync } from 'node:fs'
import { copyFile, mkdir, open, rename } from 'node:fs/promises'
import { dirname } from 'node:path'
import { openLedgerOn, type Ledger } from './ledger-core'

export type { Entry, Ledger, SpendResult, UnlockResult, WalletView } from './ledger-core'

function read(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw error
  }
}

/**
 * Le registre des crédits sur un fichier JSON écrit en entier à chaque mouvement (écriture dans un fichier
 * voisin puis renommage, donc jamais à moitié). Un seul processus à la fois, les mouvements passent un par un.
 * Sans `file`, tout reste en mémoire (les tests). Sur Cloudflare, voir `cloudflare.ts`.
 */
export function openLedger(file?: string, now: () => number = Date.now): Ledger {
  if (!file) return openLedgerOn({}, now)
  return openLedgerOn(
    {
      initial: read(file),
      label: file,
      hint: `Le dernier état sain est peut-être dans ${file}.bak.`,
      write: async (text) => {
        await mkdir(dirname(file), { recursive: true })
        // Écrit à côté, force l'écriture sur le disque, garde l'ancienne version en secours, puis remplace.
        const handle = await open(`${file}.tmp`, 'w')
        try {
          await handle.writeFile(text)
          await handle.sync()
        } finally {
          await handle.close()
        }
        await copyFile(file, `${file}.bak`).catch((error: NodeJS.ErrnoException) => {
          if (error.code !== 'ENOENT') throw error
        })
        await rename(`${file}.tmp`, file)
      },
    },
    now,
  )
}
