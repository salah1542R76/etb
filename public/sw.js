/*
 * Service worker d'Établi.
 * Au build, vite.config.ts remplace la ligne BUILD par la version et la liste des fichiers du build en cours.
 * Jamais de copie de /api/*, d'un autre site (Stripe) ni d'une requête qui n'est pas un GET : l'argent passe toujours par le réseau.
 */
const BUILD = /*BUILD*/ { version: 'dev', files: [] } /*/BUILD*/
const SHELL = `etabli-${BUILD.version}`
// Ce qui n'est pas dans la liste (polices d'autres alphabets...) : vidé à chaque nouvelle version, donc borné.
const RUNTIME = `etabli-runtime-${BUILD.version}`

/** Ce que le service worker fait d'une requête : la laisser au réseau, la traiter en page, ou en fichier statique. */
function route(request) {
  if (request.method !== 'GET') return 'reseau'
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return 'reseau'
  if (url.pathname === '/api' || url.pathname.startsWith('/api/') || url.pathname === '/sw.js') return 'reseau'
  if (request.mode === 'navigate') return 'page'
  // Une adresse avec paramètres peut changer à chaque appel : pas de copie.
  if (url.search) return 'reseau'
  return 'statique'
}

/** Copie sans redirection : le navigateur refuse une réponse redirigée pour une page. */
async function clean(response) {
  if (!response.redirected) return response
  return new Response(await response.blob(), { status: response.status, statusText: response.statusText, headers: response.headers })
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) =>
      Promise.all(
        BUILD.files.map(async (file) => {
          const response = await fetch(new Request(file, { cache: 'reload' }))
          if (!response.ok) throw new Error(`${file} : ${response.status}`)
          await cache.put(file, await clean(response))
        }),
      ),
    ),
  )
  // Pas de skipWaiting ici : la page le demande quand la personne touche « Recharger ».
})

self.addEventListener('message', (event) => {
  if (event.data === 'recharger') self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('etabli-') && k !== SHELL && k !== RUNTIME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

/** Page : toujours le réseau d'abord, pour voir la dernière version ; hors ligne, l'appli gardée ou la page d'excuse. */
async function page(request) {
  try {
    return await fetch(request)
  } catch {
    const cache = await caches.open(SHELL)
    const path = new URL(request.url).pathname
    const known = await cache.match(path)
    if (known) return known
    const shell = path.endsWith('.html') ? undefined : await cache.match('/')
    return shell ?? (await cache.match('/offline.html')) ?? Response.error()
  }
}

/** Fichier statique : la copie tout de suite, et une copie fraîche pour la prochaine fois. */
async function stale(request, event) {
  const url = new URL(request.url)
  const hit = await caches.match(request)
  // Les fichiers de /assets portent leur version dans leur nom : leur contenu ne change jamais.
  if (hit && url.pathname.startsWith('/assets/')) return hit
  const fresh = fetch(request).then(async (response) => {
    // Une page HTML à la place d'un fichier (fichier disparu après une mise en ligne) ne doit pas être gardée.
    const html = (response.headers.get('content-type') ?? '').includes('text/html')
    if (response.ok && response.type === 'basic' && !html) {
      const cache = await caches.open(BUILD.files.includes(url.pathname) ? SHELL : RUNTIME)
      await cache.put(request, response.clone())
    }
    return response
  })
  if (!hit) return fresh
  event.waitUntil(fresh.catch(() => undefined))
  return hit
}

self.addEventListener('fetch', (event) => {
  const how = route(event.request)
  if (how === 'page') event.respondWith(page(event.request))
  else if (how === 'statique') event.respondWith(stale(event.request, event))
})
