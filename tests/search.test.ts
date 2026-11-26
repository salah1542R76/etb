import { expect, test } from 'vitest'
import { compose } from '../src/core/composer'
import { DEFAULT_PREFS, type Part } from '../src/core/model'
import { findPart } from '../src/core/parts'
import { fit, keySpec, priceOf, search, words } from '../src/core/search'

const names = (q: string, first: 'pc' | 'setup' = 'pc') => search(q, first).items.map((i) => `${i.brand} ${i.name}`)

test('les mots perdent accents, majuscules et pluriels', () => {
  expect(words('Écrans BLANCHES, Mémoire')).toEqual(['ecran', 'blanc', 'memoire'])
})

test('un numéro de modèle trouve la pièce, sans ses voisines à un chiffre près', () => {
  expect(names('9800x3d')).toEqual(['AMD Ryzen 7 9800X3D'])
  expect(names('9800X3D')).toEqual(names('ryzen 9800x3d'))
  expect(names('rtx5070')).toEqual(names('5070'))
  // La 5070 tout court passe avant la 5070 Ti.
  expect(names('5070')[0]).not.toMatch(/Ti/)
  expect(names('5070').every((n) => n.includes('5070'))).toBe(true)
})

test('marque, gamme, couleur et capacité se combinent', () => {
  expect(names('ryzen 7').every((n) => n.startsWith('AMD Ryzen 7 '))).toBe(true)
  expect(names('rtx blanche').every((n) => /RTX/.test(n))).toBe(true)
  expect(search('rtx blanche').items.every((i) => i.look === 'blanc')).toBe(true)
  expect(names('corsair 32 go').every((n) => n.startsWith('Corsair') && n.includes('32 Go'))).toBe(true)
  expect(names('lian li').every((n) => n.startsWith('Lian Li'))).toBe(true)
  expect(names('alim 850w').every((n) => n.includes('850'))).toBe(true)
})

test('le type d’article et les fautes de frappe sont compris', () => {
  const mice = search('souris logitech', 'setup').items
  expect(mice.length).toBeGreaterThan(0)
  expect(mice.every((i) => 'category' in i && i.category === 'souris' && i.brand === 'Logitech')).toBe(true)
  expect(search('sourie logitec', 'setup').items.map((i) => i.id)).toEqual(mice.map((i) => i.id))
  expect(search('carte graphique').items.every((i) => 'kind' in i && i.kind === 'gpu')).toBe(true)
})

test('sans correspondance complète, on montre les plus proches, et rien pour du charabia', () => {
  const near = search('rtx 5095')
  expect(near.exact).toBe(false)
  expect(near.items.length).toBeGreaterThan(0)
  expect(search('zzzz')).toMatchObject({ items: [], exact: false })
  expect(search('  ')).toMatchObject({ items: [], exact: true })
})

test('la compatibilité reprend la réparation des remplacements', () => {
  const prefs = { ...DEFAULT_PREFS, budget: 1500 }
  const build = compose(prefs)
  expect(fit(build, prefs, build.parts.gpu).state).toBe('ici')
  // Un processeur sur un autre socket entraîne une autre carte mère, et dit pourquoi.
  const other = (['cpu-9800x3d', 'cpu-5700x'] as const).map((id) => findPart(id) as Part).find((p) => p.kind === 'cpu' && p.socket !== build.parts.cpu.socket)!
  const moved = fit(build, prefs, other)
  expect(moved.state).toBe('change')
  if (moved.state === 'change') {
    expect(moved.also).toContain('board')
    expect(moved.issue?.code).toBe('socket')
    expect(moved.build.parts.cpu.id).toBe(other.id)
  }
})

test('le prix vient des magasins cochés, sinon il est dit hors magasins', () => {
  const used = findPart('cpu-3600')!
  expect(priceOf(used, ['leboncoin'])).toMatchObject({ outside: false, offer: { store: 'leboncoin' } })
  // Le 3600 n'est plus vendu neuf : seulement Leboncoin et AliExpress.
  expect(priceOf(used, ['amazon']).outside).toBe(true)
  expect(keySpec(findPart('cpu-9800x3d')!)).toBe('8 cœurs, AM5')
})
