import { describe, expect, test } from 'vitest'
import { parseWishes } from '../src/core/wishes'

const wish = (text: string) => parseWishes(text).prefs

describe('parseWishes', () => {
  test('budget, couleur, marque, usage', () => {
    expect(wish('je veux un pc blanc nvidia à 1500 euros pour jouer en 1440p')).toMatchObject({
      budget: 1500,
      color: 'blanc',
      gpuBrand: 'nvidia',
      usage: 'jeux',
      resolution: '1440p',
    })
  })

  test.each([
    ['1 200 €', 1200],
    ['budget de 2000€', 2000],
    ['1,5k max', 1500],
    ['autour de 900 balles', 900],
  ])('budget : %s', (text, budget) => {
    expect(wish(text).budget).toBe(budget)
  })

  test('les nombres qui ne sont pas un budget sont ignorés', () => {
    expect(wish('avec une rtx 5070 et 32 go de ram en 1440p').budget).toBeUndefined()
  })

  test('mémoire et stockage', () => {
    expect(wish('32 go de ram et 2 to de stockage')).toMatchObject({ minRam: 32, minStorage: 2000 })
    expect(wish('64go ram')).toMatchObject({ minRam: 64 })
  })

  test('magasins : seulement, sans, et', () => {
    expect(wish('seulement sur amazon').stores).toEqual(['amazon'])
    expect(wish('que du leboncoin').stores).toEqual(['leboncoin'])
    expect(wish('pas d’aliexpress').stores).toEqual(['amazon', 'leboncoin'])
    expect(wish('amazon et aliexpress').stores).toEqual(['amazon', 'aliexpress'])
    expect(wish('les trois sites').stores).toEqual(['amazon', 'leboncoin', 'aliexpress'])
  })

  test('neuf veut dire sans occasion', () => {
    expect(wish('que du neuf').stores).toEqual(['amazon', 'aliexpress'])
  })

  test('silence, petit, wifi, lumières', () => {
    expect(wish('silencieux, compact, avec le wifi et du rgb')).toMatchObject({ quiet: true, compact: true, wifi: true, rgb: 'oui' })
    expect(wish('sans rgb')).toMatchObject({ rgb: 'non' })
    expect(wish('pas besoin du wifi')).toMatchObject({ wifi: false })
  })

  test('marques et négation', () => {
    expect(wish('carte graphique amd et processeur intel')).toMatchObject({ gpuBrand: 'amd', cpuBrand: 'intel' })
    expect(wish('un ryzen et une geforce')).toMatchObject({ gpuBrand: 'nvidia', cpuBrand: 'amd' })
  })

  test('usages', () => {
    expect(wish('pour streamer sur twitch').usage).toBe('stream')
    expect(wish('montage vidéo sur premiere').usage).toBe('creation')
    expect(wish('juste pour la bureautique').usage).toBe('bureau')
    expect(wish('faire tourner de l’ia en local').usage).toBe('ia')
  })

  test('budget du setup distinct de celui du pc', () => {
    expect(wish('1500 € pour le pc et 600 € pour le setup')).toMatchObject({ budget: 1500, gearBudget: 600 })
  })

  test('un accessoire avec un prix plafonne l’accessoire, pas le PC', () => {
    const { prefs, caps } = parseWishes('Une souris sans fil à moins de 60 €')
    expect(prefs.budget).toBeUndefined()
    expect(caps).toEqual({ souris: 60 })
    expect(parseWishes('pc à 1500 € et un clavier à 90 €')).toMatchObject({ prefs: { budget: 1500 }, caps: { clavier: 90 } })
  })

  test('les pièges', () => {
    expect(wish('jouer en 4K pour 2000 €')).toMatchObject({ budget: 2000, resolution: '4k' })
    expect(wish('un setup à 500 €')).toEqual({ gearBudget: 500 })
    expect(wish('au minimum 32 Go de ram').compact).toBeUndefined()
    expect(wish('ma première config, pour jouer').usage).toBe('jeux')
    expect(wish('25000 €').budget).toBe(20000)
    expect(wish('un mini pc').compact).toBe(true)
  })

  test('dit ce qu’il a compris, et rien quand il n’a rien compris', () => {
    expect(parseWishes('blanc 1500 €').understood.length).toBe(2)
    expect(parseWishes('bonjour').understood).toEqual([])
  })
})
