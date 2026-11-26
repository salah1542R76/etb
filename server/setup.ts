import { join } from 'node:path'
import { apiFrom, ledgerName, paymentsFrom, type Env } from './assemble'
import { openLedger } from './ledger'
import type { Payments } from './payments'

/**
 * Le site sur Node : les crédits sont écrits dans un fichier de `DATA_DIR`. Sur Cloudflare, voir `cloudflare.ts`.
 * Les erreurs de réglage font échouer le démarrage, pas le premier client.
 */
export function paymentsFromEnv(env: Env = process.env, warn: (message: string) => void = console.warn): Payments | undefined {
  return paymentsFrom(
    env,
    () => {
      if (/_live_/.test(env.STRIPE_SECRET_KEY ?? '') && !env.DATA_DIR?.trim()) warn('[paiement] DATA_DIR manque : les crédits sont écrits dans ./data. Sur un hébergeur sans disque durable ils disparaîtront au redémarrage.')
      return openLedger(join(env.DATA_DIR?.trim() || './data', `${ledgerName(env)}.json`))
    },
    warn,
  )
}

export const apiFromEnv = () => apiFrom(process.env, paymentsFromEnv())
