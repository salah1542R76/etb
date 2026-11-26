import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { compress } from 'hono/compress'
import { securityHeaders } from './headers'
import { apiFromEnv } from './setup'

const app = new Hono()
app.use(compress())
// Avant l'API : un gestionnaire qui répond arrête la chaîne, les réponses de l'API doivent porter ces en-têtes aussi.
app.use('*', securityHeaders)
app.use('*', async (c, next) => {
  await next()
  // Les fichiers de /assets portent leur version dans leur nom, la page jamais.
  const frozen = c.req.path.startsWith('/assets/') && c.res.status === 200
  c.header('cache-control', frozen ? 'public, max-age=31536000, immutable' : 'no-cache')
})
app.route('/', apiFromEnv())
app.use('*', serveStatic({ root: './dist' }))
app.get('/assets/*', (c) => c.notFound())
app.get('*', serveStatic({ path: './dist/index.html' }))

// Le port passé en argument gagne : en développement, PORT appartient au site.
const port = Number(process.argv[2]) || Number(process.env.PORT) || 8787
serve({ fetch: app.fetch, port }, () => console.log(`Établi : http://localhost:${port}`))
