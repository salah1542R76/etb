import { afterEach, beforeEach, expect, test, vi } from 'vitest'

/** Un navigateur réduit à son historique. */
function fakeWindow() {
  const entries = ['/']
  let at = 0
  const heard = new Map<string, () => void>()
  const go = (url: string) => {
    const u = new URL(url, 'https://etabli.test')
    win.location.search = u.search
    win.location.pathname = u.pathname
  }
  const win = {
    location: { search: '', pathname: '/', origin: 'https://etabli.test' },
    localStorage: { getItem: () => null, setItem: () => {} },
    history: {
      pushState: (_s: unknown, _t: string, url: string) => {
        entries.splice(at + 1)
        entries.push(url)
        at++
        go(url)
      },
      replaceState: (_s: unknown, _t: string, url: string) => {
        entries[at] = url
        go(url)
      },
    },
    addEventListener: (name: string, fn: () => void) => void heard.set(name, fn),
    removeEventListener: (name: string) => void heard.delete(name),
    back: () => {
      at = Math.max(0, at - 1)
      go(entries[at]!)
      heard.get('popstate')?.()
    },
    count: () => entries.length,
  }
  return win
}

let win: ReturnType<typeof fakeWindow>

beforeEach(() => {
  vi.resetModules()
  vi.useFakeTimers()
  win = fakeWindow()
  vi.stubGlobal('window', win)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('le bouton retour remonte les étapes une à une', async () => {
  const { useWorkspace, watchWorkspace } = await import('../src/state/workspace')
  const stop = watchWorkspace()
  const { setStep } = useWorkspace.getState()
  setStep('pc')
  setStep('setup')
  setStep('achat')
  const steps: string[] = []
  for (let i = 0; i < 3; i++) {
    win.back()
    vi.advanceTimersByTime(1000)
    steps.push(useWorkspace.getState().step)
  }
  expect(steps).toEqual(['setup', 'pc', 'besoin'])
  stop()
})

test('le bouton retour garde la config', async () => {
  const { useWorkspace, watchWorkspace } = await import('../src/state/workspace')
  const stop = watchWorkspace()
  const s = () => useWorkspace.getState()
  s().setPrefs({ budget: 900 })
  s().setStep('pc')
  s().setPart('gpu-5070-pny')
  vi.advanceTimersByTime(1000)
  win.back()
  vi.advanceTimersByTime(1000)
  expect(s().step).toBe('besoin')
  expect(s().prefs.budget).toBe(900)
  expect(s().build.parts.gpu.id).toBe('gpu-5070-pny')
  expect(win.location.search).toContain('b=900')
  stop()
})

test('un nouveau réglage annule le choix manuel qui le contredit', async () => {
  const { useWorkspace } = await import('../src/state/workspace')
  const s = () => useWorkspace.getState()
  s().setPart('gpu-9070xt')
  s().setPrefs({ gpuBrand: 'nvidia' })
  expect(s().build.parts.gpu.vendor).toBe('nvidia')
})

test('revenir à la proposition oublie aussi les magasins choisis pour les pièces', async () => {
  const { useWorkspace } = await import('../src/state/workspace')
  const s = () => useWorkspace.getState()
  const before = s().build.total
  const gpu = s().build.parts.gpu
  s().setStore(gpu.id, 'amazon')
  s().setStore('souris-g305', 'amazon')
  s().resetParts()
  expect(s().build.total).toBe(before)
  expect(s().choice).toEqual({ 'souris-g305': 'amazon' })
})

test('régler un curseur n’ajoute pas d’entrée dans l’historique', async () => {
  const { useWorkspace, watchWorkspace } = await import('../src/state/workspace')
  const stop = watchWorkspace()
  for (let b = 500; b < 1500; b += 50) useWorkspace.getState().setPrefs({ budget: b })
  vi.advanceTimersByTime(1000)
  expect(win.count()).toBe(1)
  expect(win.location.search).toContain('b=1450')
  stop()
})

test('une marque demandée pour une pièce remplace le choix manuel de cette pièce seulement', async () => {
  const { useWorkspace } = await import('../src/state/workspace')
  const s = () => useWorkspace.getState()
  s().setPart('gpu-9070xt')
  s().setPart('cpu-9800x3d')
  s().applyAdvice({ prefs: { brands: { gpu: ['Gigabyte'] } }, parts: [], gear: [] })
  expect(s().custom.gpu).toBeUndefined()
  expect(s().custom.cpu).toBe('cpu-9800x3d')
  expect(s().build.parts.gpu.brand).toBe('Gigabyte')
})

test('un accessoire trouvé par la recherche coche sa catégorie et s’annule', async () => {
  const { useWorkspace } = await import('../src/state/workspace')
  const s = () => useWorkspace.getState()
  const before = s().categories
  if (before.includes('lampe')) s().toggleCategory('lampe')
  const lamp = (await import('../src/core/gear')).gearOf('lampe')[0]!
  s().setGear(lamp.id)
  expect(s().categories).toContain('lampe')
  expect(s().gear.lines.find((l) => l.category === 'lampe')?.item.id).toBe(lamp.id)
  s().undo()
  expect(s().categories).not.toContain('lampe')
})
