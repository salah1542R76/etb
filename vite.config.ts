import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'

/**
 * Les fichiers du build que le service worker garde dès l'installation : les pages, le code, le style, les polices
 * latines et les petites images. Les captures d'écran ne servent qu'à la fenêtre d'installation ; les polices
 * cyrilliques ou grecques ne se chargent que si un texte en a besoin.
 */
export function precacheList(files: string[]): string[] {
  const keep = (f: string) =>
    /^[^/]+\.html$/.test(f) ||
    /^assets\/[^/]+\.(js|css)$/.test(f) ||
    /^assets\/[^/]+-latin-(?!ext-)[^/]+\.woff2$/.test(f) ||
    (/^[^/]+\.(png|svg|jpg|webmanifest)$/.test(f) && !f.startsWith('screenshot-'))
  return files
    .filter(keep)
    .map((f) => (f === 'index.html' ? '/' : `/${f}`))
    .sort()
}

const BUILD_LINE = /\/\*BUILD\*\/.*\/\*\/BUILD\*\//

/** Inscrit la version et la liste dans le service worker ; casse le build plutôt que d'envoyer un worker vide. */
export function injectBuild(source: string, files: string[], version: string): string {
  if (!BUILD_LINE.test(source)) throw new Error('public/sw.js : repère /*BUILD*/ introuvable')
  return source.replace(BUILD_LINE, JSON.stringify({ version, files }))
}

/** Après l'écriture de dist/ : liste ce qui a été produit et signe le tout, pour que chaque build change le worker. */
function serviceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'etabli-sw',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const all = readdirSync(outDir, { recursive: true, encoding: 'utf8' }).map((f) => f.replaceAll('\\', '/'))
      const files = precacheList(all)
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f === '/' ? 'index.html' : f.slice(1))))
      const sw = join(outDir, 'sw.js')
      writeFileSync(sw, injectBuild(readFileSync(sw, 'utf8'), files, hash.digest('hex').slice(0, 12)))
    },
  }
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:8787' } },
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
})
