import { describe, expect, test } from 'vitest'
import { GEAR } from '../src/core/gear'
import { keyboardLook, mouseLook, screenLook } from '../src/scene/gearlook'

const one = (id: string) => GEAR.find((g) => g.id === `${g.category}-${id}`)!
const of = (category: string) => GEAR.filter((g) => g.category === category)

describe('modèles 3D différents selon l’article', () => {
  test('un clavier d’entrée de gamme et un clavier haut de gamme ne se ressemblent pas', () => {
    expect(keyboardLook(one('k120'))).toMatchObject({ light: 'aucune', chunky: true, metal: false })
    expect(keyboardLook(one('falchion'))).toMatchObject({ light: 'arcenciel', metal: true, control: 'barre' })
    for (const g of of('clavier')) expect(keyboardLook(g).light === 'aucune').toBe(!g.rgb)
  })

  test('chaque souris a sa propre silhouette', () => {
    const shapes = of('souris').map((g) => JSON.stringify(mouseLook(g)))
    expect(new Set(shapes).size).toBe(shapes.length)
    expect(mouseLook(one('mxvertical')).vertical).toBe(true)
  })

  test('les écrans changent de bords et de pied selon la gamme', () => {
    expect(screenLook(one('24g411'))).toMatchObject({ foot: 'plat', slim: false })
    expect(screenLook(one('pg32'))).toMatchObject({ foot: 'trepied', slim: true, rearLight: true })
    expect(screenLook(one('xl2546x')).foot).toBe('pro')
    expect(new Set(of('ecran').map((g) => screenLook(g).foot)).size).toBe(6)
  })
})
