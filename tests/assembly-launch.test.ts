import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { DEFAULT_PREFS } from '../src/core/model'

// La vue 3D n'importe pas ici : seul compte ce que le lancement envoie au serveur.
vi.mock('../src/state/workspace', () => ({
  useWorkspace: { getState: () => ({ prefs: DEFAULT_PREFS, step: 'pc', setView: () => {} }) },
}))

const local = new Map<string, string>()
const session = new Map<string, string>()
const store = (map: Map<string, string>) => ({ getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k) })

beforeEach(() => {
  local.clear()
  session.clear()
  vi.stubGlobal('localStorage', store(local))
  vi.stubGlobal('sessionStorage', store(session))
})
afterEach(() => vi.unstubAllGlobals())

/** Réponses du serveur, dans l'ordre ; 'down' coupe la connexion après que la demande est partie. */
function server(replies: ({ status: number; body: unknown } | 'down')[]) {
  const sent: string[] = []
  vi.stubGlobal('fetch', async (_path: string, init: RequestInit = {}) => {
    sent.push((JSON.parse(String(init.body)) as { launchId: string }).launchId)
    const reply = replies.shift() ?? 'down'
    if (reply === 'down') throw new TypeError('Failed to fetch')
    return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'content-type': 'application/json' } })
  })
  return sent
}

async function fresh() {
  vi.resetModules()
  const { useWallet } = await import('../src/state/wallet')
  const { useAssembly } = await import('../src/state/assembly')
  const { fingerprint } = await import('../src/core/credits')
  useWallet.setState({ ready: true, paywall: true })
  return { useAssembly, print: fingerprint(DEFAULT_PREFS, 'pc') }
}

test('réponse perdue : le nouvel essai renvoie le même identifiant, donc le serveur ne repaie pas', async () => {
  const { useAssembly, print } = await fresh()
  const sent = server(['down', { status: 200, body: { print, paid: 0, replay: true, credits: 400, unlocks: [] } }])
  expect(await useAssembly.getState().launch()).toBe(false)
  expect(useAssembly.getState().paidHere(print)).toBe(false)
  expect(await useAssembly.getState().launch()).toBe(true)
  expect(sent).toHaveLength(2)
  expect(sent[1]).toBe(sent[0])
  expect(useAssembly.getState().paidHere(print)).toBe(true)
})

test('crédits manquants : l’identifiant reste, rien n’a été débité', async () => {
  const { useAssembly, print } = await fresh()
  const sent = server([{ status: 402, body: { error: 'Il te manque des crédits.', credits: 0 } }, { status: 200, body: { print, paid: 600, credits: 0, unlocks: [] } }])
  expect(await useAssembly.getState().launch()).toBe(false)
  expect(await useAssembly.getState().launch()).toBe(true)
  expect(sent[1]).toBe(sent[0])
})

test('lancement d’un autre portefeuille (409) : on oublie l’identifiant et le suivant est neuf', async () => {
  const { useAssembly, print } = await fresh()
  const sent = server([{ status: 409, body: { error: 'Ce lancement appartient à un autre portefeuille.' } }, { status: 200, body: { print, paid: 600, credits: 0, unlocks: [] } }])
  expect(await useAssembly.getState().launch()).toBe(false)
  expect(await useAssembly.getState().launch()).toBe(true)
  expect(sent[1]).not.toBe(sent[0])
})

test('config changée : un nouvel identifiant, l’ancien lancement payé ne sert pas', async () => {
  const { useAssembly } = await fresh()
  session.set('etabli.montage', JSON.stringify({ launchId: 'a'.repeat(32), print: 'autre-config' }))
  const sent = server(['down'])
  await useAssembly.getState().launch()
  expect(sent[0]).not.toBe('a'.repeat(32))
})
