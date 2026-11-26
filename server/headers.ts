import type { MiddlewareHandler } from 'hono'

/**
 * Le visiteur est-il en https ? Derrière un relais, l'en-tête donne son protocole (le premier de la liste, celui du
 * visiteur) ; sur Cloudflare c'est l'adresse reçue qui le dit.
 */
export const isHttps = (c: { req: { url: string; header(name: string): string | undefined } }): boolean =>
  c.req.header('x-forwarded-proto')?.split(',')[0]?.trim() === 'https' || new URL(c.req.url).protocol === 'https:'

/**
 * En-têtes de sécurité des réponses du site.
 * Le code secret du portefeuille vit dans le navigateur : pas de cadre étranger, pas de base ni d'objet détournés.
 */
export const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next()
  c.header('x-content-type-options', 'nosniff')
  c.header('referrer-policy', 'strict-origin-when-cross-origin')
  c.header('content-security-policy', "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'")
  if (isHttps(c)) c.header('strict-transport-security', 'max-age=31536000')
}
