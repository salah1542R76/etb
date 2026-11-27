import { beforeEach, expect, test } from 'vitest'
import { DEFAULT_STATE } from '../src/core/share'
import { EXAMPLES_FR, useRemote } from '../src/state/remote'
import { useWallet } from '../src/state/wallet'
import { findPart } from '../src/core/parts'
import { stateQuery, useWorkspace } from '../src/state/workspace'

// Sans Claude branché : tout passe par le comprend-tout local.
beforeEach(() => {
  useRemote.setState({ ai: false, busy: false, messages: [] })
  useWallet.setState({ paywall: false, ready: true, unlocks: [], admin: false })
  useWorkspace.getState().restart()
})

const ask = async (text: string) => {
  await useRemote.getState().ask(text)
  return useRemote.getState().messages.at(-1)!
}

test('« plus de mémoire » change la config affichée et le dit', async () => {
  const before = useWorkspace.getState().build.parts.ram.gb
  const said = await ask('plus de mémoire')
  const after = useWorkspace.getState()
  expect(after.prefs.minRam).toBeGreaterThan(DEFAULT_STATE.prefs.minRam)
  expect(after.build.parts.ram.gb).toBeGreaterThan(before)
  expect(said.understood).toContain(`mémoire : ${after.prefs.minRam} Go`)
})

test('accessoires ajoutés et retirés, puis tout remis par défaut', async () => {
  await ask('ajoute une webcam, sans casque')
  expect(useWorkspace.getState().categories).toContain('webcam')
  expect(useWorkspace.getState().categories).not.toContain('casque')
  await ask('remets par défaut')
  expect(useWorkspace.getState().categories).toEqual(DEFAULT_STATE.categories)
  expect(useWorkspace.getState().prefs).toEqual(DEFAULT_STATE.prefs)
})

test('« garde la carte graphique » la retient quand la couleur change', async () => {
  const gpu = useWorkspace.getState().build.parts.gpu.id
  await ask('garde la carte graphique, passe en blanc')
  expect(useWorkspace.getState().prefs.color).toBe('blanc')
  expect(useWorkspace.getState().build.parts.gpu.id).toBe(gpu)
})

test('config masquée : la mémoire qu’on ne voit pas ne sert pas de départ', async () => {
  useWorkspace.getState().setPrefs({ budget: 2500 })
  expect(useWorkspace.getState().build.parts.ram.gb).toBe(32)
  useWallet.setState({ paywall: true, ready: true, unlocks: [], admin: false })
  const said = await ask('plus de mémoire')
  expect(useWorkspace.getState().prefs.minRam).toBe(32)
  expect(said.understood).toEqual(['mémoire : 32 Go'])
})

test('chaque exemple proposé est compris en entier', async () => {
  for (const example of EXAMPLES_FR) {
    useWorkspace.getState().restart()
    const said = await ask(example)
    expect(said.understood?.length, example).toBeGreaterThan(0)
    // « 240 Hz » reste signalé : le catalogue ne note pas la fréquence de chaque écran.
    expect(said.missed?.filter((m) => !m.includes('Hz')), example).toEqual([])
  }
})

test('config masquée : aucune pièce ni aucun accessoire masqué ne finit dans l’adresse', async () => {
  useWallet.setState({ paywall: true, ready: true, unlocks: [], admin: false })
  const masked = () => {
    const s = useWorkspace.getState()
    return [...s.build.lines.map((l) => l.part.id).filter((id) => !['gpu', 'cpu'].includes(findPart(id)!.kind)), ...s.gear.lines.filter((l) => !['ecran', 'chaise'].includes(l.category)).map((l) => l.item.id)]
  }
  for (const text of ['garde le boîtier', 'garde l’alim', 'garde la ram', 'garde le ssd', 'autre marque de ram', 'alim 1000w', 'garde le clavier et la souris', 'clavier mécanique', 'autre marque de souris']) {
    useWorkspace.getState().restart()
    const hiddenIds = masked()
    const said = await ask(text)
    const query = stateQuery()
    for (const id of hiddenIds) expect(query, `${text} : ${id}`).not.toContain(id)
    expect(Object.keys(useWorkspace.getState().custom).filter((k) => k !== 'gpu' && k !== 'cpu'), text).toEqual([])
    expect(Object.keys(useWorkspace.getState().gearCustom).filter((k) => k !== 'ecran' && k !== 'chaise'), text).toEqual([])
    expect(said.missed?.join(), text).toContain('débloque')
  }
})
