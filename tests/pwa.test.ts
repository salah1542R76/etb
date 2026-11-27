import { existsSync, readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, test, vi } from 'vitest'
import { encodeState, DEFAULT_STATE } from '../src/core/share'
import { installMode } from '../src/pwa'
import { startState } from '../src/state/workspace'
import { injectBuild, precacheList } from '../vite.config'

const ORIGIN = 'https://etbpc.fr'
const FILES = ['/', '/assets/index-abc.js', '/icon-192.png', '/offline.html', '/retractation.html']

type Req = { url: string; method: string; mode: string }
const req = (path: string, o: Partial<Req> = {}): Req => ({ url: new URL(path, ORIGIN).href, method: 'GET', mode: 'no-cors', ...o })

/** Réponse comme celle d'un fetch du même site (type « basic »), qu'un Response construit à la main n'a pas. */
function reply(body: string, type = 'text/javascript', extra: { status?: number; redirected?: boolean } = {}) {
  const res = new Response(body, { status: extra.status ?? 200, headers: { 'content-type': type } })
  Object.defineProperty(res, 'type', { value: 'basic' })
  if (extra.redirected) Object.defineProperty(res, 'redirected', { value: true })
  return res
}

/** Fait tourner le vrai public/sw.js (avec la liste injectée) dans un faux navigateur. */
function loadSw(net: (url: string) => Response | Promise<Response>) {
  const listeners: Record<string, (e: unknown) => void> = {}
  const store = new Map<string, Map<string, Response>>()
  const key = (r: string | { url: string }) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).href
  const open = async (name: string) => {
    if (!store.has(name)) store.set(name, new Map())
    const m = store.get(name)!
    return { put: async (r: string | Req, res: Response) => void m.set(key(r), res), match: async (r: string | Req) => m.get(key(r))?.clone() }
  }
  const caches = {
    open,
    keys: async () => [...store.keys()],
    delete: async (n: string) => store.delete(n),
    match: async (r: Req) => {
      for (const m of store.values()) if (m.has(key(r))) return m.get(key(r))!.clone()
      return undefined
    },
  }
  const fetched: string[] = []
  const fetch = async (r: string | { url: string }) => {
    fetched.push(key(r))
    return net(key(r))
  }
  class Request {
    url: string
    constructor(input: string) {
      this.url = key(input)
    }
  }
  const self = { location: { origin: ORIGIN }, addEventListener: (t: string, f: (e: unknown) => void) => (listeners[t] = f), skipWaiting: vi.fn(), clients: { claim: vi.fn(async () => undefined) } }
  const source = injectBuild(readFileSync('public/sw.js', 'utf8'), FILES, 'v2')
  runInNewContext(source, { self, caches, fetch, Request, Response, URL, console })

  const lifecycle = async (type: string) => {
    let wait: Promise<unknown> = Promise.resolve()
    listeners[type]!({ waitUntil: (p: Promise<unknown>) => (wait = p) })
    await wait
  }
  const request = async (r: Req) => {
    let answer: Promise<Response> | undefined
    const later: Promise<unknown>[] = []
    listeners.fetch!({ request: r, respondWith: (p: Promise<Response>) => (answer = p), waitUntil: (p: Promise<unknown>) => later.push(p) })
    const res = answer && (await answer)
    await Promise.all(later)
    return res
  }
  return { self, store, fetched, lifecycle, request, message: (data: unknown) => listeners.message!({ data }) }
}

const site = (url: string) => {
  const path = new URL(url).pathname
  if (path === '/retractation.html') return reply('rétractation', 'text/html', { redirected: true })
  if (path === '/' || path.endsWith('.html')) return reply(`page ${path}`, 'text/html')
  return reply(`fichier ${path}`)
}

describe('liste des fichiers gardés', () => {
  test('garde la page, le code, les polices latines et les icônes ; laisse le reste', () => {
    const dist = [
      'index.html',
      'offline.html',
      'sw.js',
      '_headers',
      'manifest.webmanifest',
      'icon-192.png',
      'screenshot-wide.jpg',
      'assets/index-abc.js',
      'assets/index-abc.css',
      'assets/inter-latin-wght-normal-x.woff2',
      'assets/inter-latin-ext-wght-normal-x.woff2',
      'assets/inter-cyrillic-wght-normal-x.woff2',
      'assets/dm-mono-latin-400-normal-x.woff2',
      'assets/dm-mono-latin-400-normal-x.woff',
    ]
    expect(precacheList(dist)).toEqual([
      '/',
      '/assets/dm-mono-latin-400-normal-x.woff2',
      '/assets/index-abc.css',
      '/assets/index-abc.js',
      '/assets/inter-latin-wght-normal-x.woff2',
      '/icon-192.png',
      '/manifest.webmanifest',
      '/offline.html',
    ])
  })

  test('inscrit la liste dans le worker, et casse le build si le repère manque', () => {
    const out = injectBuild(readFileSync('public/sw.js', 'utf8'), ['/'], 'abc')
    expect(out).toContain('const BUILD = {"version":"abc","files":["/"]}')
    expect(() => injectBuild('const BUILD = {}', ['/'], 'abc')).toThrow(/BUILD/)
  })
})

describe('service worker', () => {
  test('installe tous les fichiers, sans garder de redirection, et attend le feu vert', async () => {
    const sw = loadSw(site)
    await sw.lifecycle('install')
    const shell = sw.store.get('etabli-v2')!
    expect([...shell.keys()].sort()).toEqual(FILES.map((f) => ORIGIN + f).sort())
    expect(shell.get(`${ORIGIN}/retractation.html`)!.redirected).toBe(false)
    expect(sw.self.skipWaiting).not.toHaveBeenCalled()
    sw.message('recharger')
    expect(sw.self.skipWaiting).toHaveBeenCalledOnce()
  })

  test('un fichier manquant fait échouer l’installation (l’ancienne version reste)', async () => {
    const sw = loadSw((url) => (url.endsWith('.js') ? reply('', 'text/plain', { status: 404 }) : site(url)))
    await expect(sw.lifecycle('install')).rejects.toThrow(/404/)
  })

  test('ne touche jamais à l’API, au paiement ni aux envois', async () => {
    const sw = loadSw(site)
    await sw.lifecycle('install')
    for (const r of [
      req('/api/wallet'),
      req('/api/checkout', { method: 'POST' }),
      req('/api/unlock', { mode: 'navigate' }),
      req('https://checkout.stripe.com/c/pay/cs_test_1', { mode: 'navigate' }),
      req('https://js.stripe.com/v3'),
      req('/assets/index-abc.js', { method: 'POST' }),
      req('/sw.js'),
      req('/icon-192.png?v=2'),
    ])
      expect(await sw.request(r)).toBeUndefined()
  })

  test('une page vient du réseau et n’est jamais gardée (retour de Stripe compris)', async () => {
    const sw = loadSw(site)
    await sw.lifecycle('install')
    const res = await sw.request(req('/?achat=ok&session_id=cs_live_1', { mode: 'navigate' }))
    expect(await res!.text()).toBe('page /')
    const keys = [...sw.store.values()].flatMap((m) => [...m.keys()])
    expect(keys.some((k) => k.includes('session_id'))).toBe(false)
  })

  test('hors ligne : l’appli gardée, la page connue, sinon la page d’excuse', async () => {
    let online = true
    const sw = loadSw((url) => {
      if (!online) throw new TypeError('Failed to fetch')
      return site(url)
    })
    await sw.lifecycle('install')
    online = false
    const nav = (path: string) => sw.request(req(path, { mode: 'navigate' })).then((r) => r!.text())
    expect(await nav('/?v=pc')).toBe('page /')
    expect(await nav('/retractation.html')).toBe('rétractation')
    expect(await nav('/inconnue.html')).toBe('page /offline.html')
    expect(await sw.request(req('/assets/index-abc.js')).then((r) => r!.text())).toBe('fichier /assets/index-abc.js')
  })

  test('fichier statique : la copie tout de suite, mise à jour derrière ; /assets jamais redemandé', async () => {
    let version = 1
    const sw = loadSw((url) => (url.endsWith('.png') ? reply(`icône ${version}`, 'image/png') : site(url)))
    await sw.lifecycle('install')
    version = 2
    expect(await sw.request(req('/icon-192.png')).then((r) => r!.text())).toBe('icône 1')
    expect(await sw.request(req('/icon-192.png')).then((r) => r!.text())).toBe('icône 2')
    sw.fetched.length = 0
    await sw.request(req('/assets/index-abc.js'))
    expect(sw.fetched).toEqual([])
  })

  test('une page HTML servie à la place d’un fichier n’est pas gardée', async () => {
    const sw = loadSw((url) => (url.includes('old') ? reply('<html>', 'text/html') : site(url)))
    await sw.request(req('/assets/old-123.js'))
    const keys = [...sw.store.values()].flatMap((m) => [...m.keys()])
    expect(keys).not.toContain(`${ORIGIN}/assets/old-123.js`)
  })

  test('à l’activation, efface les anciennes versions et rien d’autre', async () => {
    const sw = loadSw(site)
    for (const n of ['etabli-v1', 'etabli-runtime-v1', 'etabli-v2', 'autre-site']) sw.store.set(n, new Map())
    await sw.lifecycle('activate')
    expect([...sw.store.keys()].sort()).toEqual(['autre-site', 'etabli-v2'])
    expect(sw.self.clients.claim).toHaveBeenCalled()
  })
})

describe('installer l’appli', () => {
  const base = { standalone: false, prompt: false, ua: 'Mozilla/5.0 (Windows NT 10.0) Chrome/142', touchPoints: 0 }
  test('rien quand c’est déjà l’appli, le bouton s’il existe, le geste sur iPhone et iPad', () => {
    expect(installMode({ ...base, standalone: true, prompt: true })).toBe('installee')
    expect(installMode({ ...base, prompt: true })).toBe('bouton')
    expect(installMode({ ...base, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1' })).toBe('ios')
    expect(installMode({ ...base, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', touchPoints: 5 })).toBe('ios')
    expect(installMode({ ...base, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15' })).toBe('aucun')
    expect(installMode(base)).toBe('aucun')
  })
})

describe('ouverture depuis l’icône', () => {
  const saved = encodeState({ ...DEFAULT_STATE, prefs: { ...DEFAULT_STATE.prefs, budget: 2400 } })
  test('l’icône et les raccourcis gardent la config de l’appareil, l’adresse ne choisit que l’étape', () => {
    expect(startState('source=pwa', saved).prefs.budget).toBe(2400)
    expect(startState('source=pwa', saved).step).toBe(DEFAULT_STATE.step)
    expect(startState('source=raccourci&v=3d', saved)).toMatchObject({ step: '3d', prefs: { budget: 2400 } })
    expect(startState('source=pwa', null)).toEqual(DEFAULT_STATE)
  })
  test('un lien partagé passe toujours avant la config gardée', () => {
    expect(startState('b=900', saved).prefs.budget).toBe(900)
    expect(startState('', saved)).toMatchObject({ step: 'besoin', prefs: { budget: 2400 } })
  })
  test('un lien d’invitation garde la config de l’appareil : seul le code de parrainage est lu', () => {
    expect(startState('parrain=abc123', saved)).toEqual(startState('', saved))
    expect(startState('parrain=abc123', null)).toEqual(DEFAULT_STATE)
    // Un lien partagé qui porte aussi un code reste un lien partagé.
    expect(startState('b=900&parrain=abc123', saved).prefs.budget).toBe(900)
  })
})

describe('manifeste', () => {
  const manifest = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
  const png = (src: string) => {
    const b = readFileSync(`public${src}`)
    return { size: `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`, alpha: b[25] === 6 || b[25] === 4 }
  }

  test('a ce qu’il faut pour s’installer', () => {
    expect(manifest).toMatchObject({ id: '/', scope: '/', display: 'standalone', lang: 'fr' })
    expect(manifest.start_url).toMatch(/^\/\?source=/)
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true)
    expect(manifest.screenshots.map((s: { form_factor: string }) => s.form_factor).sort()).toEqual(['narrow', 'wide'])
    for (const s of manifest.shortcuts) expect(s.url).toMatch(/^\/\?source=raccourci/)
  })

  test('chaque image existe à la taille annoncée ; l’icône iOS est pleine', () => {
    for (const icon of manifest.icons.filter((i: { type: string }) => i.type === 'image/png')) expect(png(icon.src).size).toBe(icon.sizes)
    for (const shot of manifest.screenshots) {
      expect(existsSync(`public${shot.src}`)).toBe(true)
      const b = readFileSync(`public${shot.src}`)
      // Taille d'un JPEG : premier bloc SOF0/SOF2.
      let i = 2
      while (b[i + 1] !== 0xc0 && b[i + 1] !== 0xc2) i += 2 + b.readUInt16BE(i + 2)
      expect(`${b.readUInt16BE(i + 7)}x${b.readUInt16BE(i + 5)}`).toBe(shot.sizes)
    }
    expect(png('/apple-touch-icon.png')).toEqual({ size: '180x180', alpha: false })
    expect(png('/icon-maskable-512.png')).toEqual({ size: '512x512', alpha: false })
  })
})
