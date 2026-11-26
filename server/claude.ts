import Anthropic from '@anthropic-ai/sdk'

/** Lu à chaque appel et non au chargement du fichier : sur Cloudflare, les réglages ne sont sûrs qu'une fois une requête arrivée. */
export const modelName = (): string => process.env.CLAUDE_MODEL?.trim() || 'claude-opus-5-5'

export function claudeFromEnv(): Anthropic | undefined {
  return process.env.ANTHROPIC_API_KEY?.trim() ? new Anthropic({ maxRetries: 1, timeout: 120_000 }) : undefined
}

/** Si un filtre de sécurité refuse une demande par erreur, l'API la repasse à un autre modèle. */
export const fallbackFor = (model: string): { betas?: ['server-side-fallback-2026-07-01']; fallbacks?: 'default' } =>
  /^claude-(opus-5|sonnet-5-5|fable-5)/.test(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}
