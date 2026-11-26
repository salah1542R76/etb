/**
 * Ce qu'on utilise du module `cloudflare:workers`, que seul l'exécuteur de Cloudflare fournit.
 * Écrit à la main pour ne pas dépendre de tous les types de la plateforme.
 */
declare module 'cloudflare:workers' {
  export interface DurableObjectState {
    storage: {
      get(keys: string[]): Promise<Map<string, unknown>>
      put(entries: Record<string, unknown>): Promise<void>
      delete(keys: string[]): Promise<number>
    }
    blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>
  }

  export class DurableObject<Env = unknown> {
    constructor(ctx: DurableObjectState, env: Env)
    protected ctx: DurableObjectState
    protected env: Env
  }
}
