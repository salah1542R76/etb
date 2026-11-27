import { describe, expect, test } from 'vitest'
import { DEFAULT_PREFS } from '../src/core/model'
import { GAMES } from '../src/core/games'
import { blend, parseWishes } from '../src/core/wishes'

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

describe('phrases de la vraie vie', () => {
  test.each<[string, object]>([
    // Marques
    ['MSI blanc', { prefs: { color: 'blanc', brands: { all: ['MSI'] } }, understood: ['MSI', 'blanc'] }],
    ['msi', { prefs: { brands: { all: ['MSI'] } } }],
    ['gigabyte aorus', { prefs: { brands: { all: ['Gigabyte'] } } }],
    ['carte mère asus tuf', { prefs: { brands: { board: ['Asus'] } } }],
    ['une carte-mere MSI avec un boitier NZXT', { prefs: { brands: { board: ['MSI'], case: ['NZXT'] } } }],
    // be quiet! est au catalogue (Pure Power 13 M) ; Noctua ne fait pas d'alimentation : on le dit au lieu de promettre.
    ['alim be quiet', { prefs: { brands: { psu: ['be quiet!'] } } }],
    ['alim noctua', { prefs: {}, missed: ['alimentation Noctua (pas au catalogue)'] }],
    ['ventirad noctua', { prefs: { brands: { cooler: ['Noctua'] } } }],
    ['ram g.skill 32 go', { prefs: { brands: { ram: ['G.Skill'] }, minRam: 32 } }],
    ['ssd samsung 2 to', { prefs: { brands: { ssd: ['Samsung'] }, minStorage: 2000 } }],
    ['souris logitech sans fil', { prefs: { brands: { souris: ['Logitech'] }, wireless: true } }],
    ['clavier razer', { prefs: { brands: { clavier: ['Razer'] } } }],
    ['casque hyperx', { prefs: { brands: { casque: ['HyperX'] } } }],
    ['boitier nzxt h5 blanc', { prefs: { brands: { case: ['NZXT'] }, color: 'blanc' } }],
    ['pas de rgb, silencieux, boitier lian li', { prefs: { brands: { case: ['Lian Li'] }, quiet: true, rgb: 'non' } }],
    ['sauf MSI', { prefs: { avoidBrands: ['MSI'] } }],
    ['pas de msi', { prefs: { avoidBrands: ['MSI'] } }],
    ['j’évite les corsair', { prefs: { avoidBrands: ['Corsair'] } }],
    // Marques qu'on ne vend pas : on le dit
    ['Crucial', { prefs: {}, missed: ['Crucial (pas au catalogue)'] }],
    ['ram msi', { missed: ['mémoire vive MSI (pas au catalogue)'] }],
    ['boitier phanteks', { missed: ['Phanteks (pas au catalogue)'] }],
    // Modèles
    ['config asus rog blanche rtx 5070', { prefs: { gpuChip: 'RTX 5070', color: 'blanc', brands: { gpu: ['Asus'] } } }],
    ['une rtx 4070 super', { prefs: { gpuChip: 'RTX 4070 Super', gpuBrand: 'nvidia' } }],
    ['rx 9070 xt', { prefs: { gpuChip: 'RX 9070 XT', gpuBrand: 'amd' } }],
    ['une 5070ti', { prefs: { gpuChip: 'RTX 5070 Ti' } }],
    ['une 4060', { prefs: { gpuChip: 'RTX 4060' } }],
    ['ryzen 7 9800x3d', { prefs: { cpuBrand: 'amd' }, parts: ['cpu-9800x3d'] }],
    ['i5 14600k', { prefs: { cpuBrand: 'intel' }, parts: ['cpu-14600kf'] }],
    ['un 7600 et une 5070', { prefs: { gpuChip: 'RTX 5070' }, parts: ['cpu-7600'] }],
    ['rtx 4090', { missed: ['RTX 4090 (pas au catalogue)'] }],
    // Jeux et images par seconde
    ['cs2', { prefs: { usage: 'esport' }, game: 'cs2' }],
    ['counter strike 2', { prefs: { usage: 'esport' }, game: 'cs2' }],
    ['je veux jouer à cs2 en 240hz', { prefs: { usage: 'esport', resolution: '1080p' }, game: 'cs2' }],
    // Valorant n'a plus de mesure publiée (noData) : il est compris, mais aucun chiffre à montrer.
    ['pour faire de la compet sur valorant', { prefs: { usage: 'esport' }, understood: ['Valorant', 'esport'], game: undefined }],
    ['valo en ranked', { prefs: { usage: 'esport' }, understood: ['Valorant', 'esport'] }],
    ['lol', { prefs: { usage: 'esport' }, understood: ['League of Legends', 'esport'] }],
    ['battlefield 6', { prefs: { usage: 'jeux' }, game: 'bf6' }],
    ['un pc pour bf6', { game: 'bf6' }],
    ['arc raiders', { prefs: { usage: 'jeux' }, game: 'arcraiders' }],
    ['monster hunter wilds en 1440p', { prefs: { usage: 'jeux', resolution: '1440p' }, game: 'mhwilds' }],
    ['black ops 7', { game: 'bo7', understood: ['Call of Duty : Black Ops 7', 'jeux'] }],
    ['call of duty bo7', { game: 'bo7', understood: ['Call of Duty : Black Ops 7', 'jeux'] }],
    ['cod', { game: 'cod' }],
    ['call of duty warzone', { understood: ['Call of Duty : Warzone', 'jeux'] }],
    ['pc pour cyberpunk 2077', { understood: ['Cyberpunk 2077', 'jeux'], game: 'cyberpunk' }],
    ['valorant 300 fps', { prefs: { usage: 'esport', resolution: '1080p' } }],
    ['pc gamer 1000 balles pour fortnite', { prefs: { usage: 'jeux', budget: 1000 }, game: 'fortnite' }],
    ['gta 6', { missed: ['GTA VI (pas sorti sur PC)'] }],
    ['cyberpunk en 4k', { prefs: { usage: 'jeux', resolution: '4k' }, game: 'cyberpunk' }],
    // Budgets
    ['1500e', { prefs: { budget: 1500 } }],
    ['pc gamer 1500 e', { prefs: { budget: 1500 } }],
    ['budget 1500', { prefs: { budget: 1500 } }],
    ['max 1200', { prefs: { budget: 1200 } }],
    ['pas plus de 900 balles', { prefs: { budget: 900 } }],
    ['2500', { prefs: { budget: 2500 } }],
    ['1k', { prefs: { budget: 1000 } }],
    ['1k5', { prefs: { budget: 1500 } }],
    ['entre 800 et 1000 €', { prefs: { budget: 1000 } }],
    ['de 1000 à 1300 euros', { prefs: { budget: 1300 } }],
    ['3600 €', { prefs: { budget: 3600 }, parts: [] }],
    ['1200€ tout compris avec ecran', { prefs: { budget: 800, gearBudget: 400 } }],
    ['cs2 à 240 fps max 1200', { prefs: { usage: 'esport', budget: 1200 } }],
    // Couleurs et lumières
    ['tout sauf blanc', { prefs: { color: 'noir' } }],
    ['pas blanc', { prefs: { color: 'noir' } }],
    ['je veux un pc tout blanc avec des leds', { prefs: { color: 'blanc', rgb: 'oui' } }],
    ['pas de leds', { prefs: { rgb: 'non' } }],
    ['un pc sobre', { prefs: { rgb: 'non' } }],
    ['pc rose', { missed: ['rose (seulement noir ou blanc)'] }],
    // Fautes et argot
    ['j veux 1 pc gamr blan pour fornite', { prefs: { color: 'blanc', usage: 'jeux' }, game: 'fortnite' }],
    ['nvidea', { prefs: { gpuBrand: 'nvidia' } }],
    ['amd', { prefs: { cpuBrand: 'amd' } }],
    ['full amd', { prefs: { cpuBrand: 'amd', gpuBrand: 'amd' } }],
    ['pas de nvidia', { prefs: { gpuBrand: 'amd' } }],
    ['avec le wi fi', { prefs: { wifi: true } }],
    ['que de l’occaz', { prefs: { stores: ['leboncoin'] } }],
    // Écran et accessoires
    ['ecran 27 pouces 144hz', { prefs: { screen: { inches: 27 } }, missed: ['écran 144 Hz (pas de tri par fréquence)'] }],
    ['un écran oled incurvé', { prefs: { screen: { oled: true, curved: true } } }],
    ['200 € pour l’écran', { caps: { ecran: 200 } }],
    // Combinaisons
    [
      'PC blanc MSI avec une RTX 5070 pour CS2 en 240 Hz, 1200 €, silencieux, pas de Corsair',
      { prefs: { color: 'blanc', gpuChip: 'RTX 5070', usage: 'esport', resolution: '1080p', budget: 1200, quiet: true, avoidBrands: ['Corsair'] }, game: 'cs2' },
    ],
  ])('%s', (text, expected) => {
    expect(parseWishes(text)).toMatchObject(expected)
  })

  test.each<[string, object]>([
    // Un chipset nomme une carte mère, pas une carte graphique Arc.
    ['carte mère MSI B650', { brands: { board: ['MSI'] } }],
    ['msi b650 tomahawk', { brands: { board: ['MSI'] } }],
    ['asus b650', { brands: { board: ['Asus'] } }],
    ['b850 asus', { brands: { board: ['Asus'] } }],
    ['x870 msi', { brands: { board: ['MSI'] } }],
    // Le refus placé devant la pièce vise la marque qui la suit.
    ['pas de carte mère asus', { avoidBrands: ['Asus'] }],
    ['je veux pas de carte graphique msi', { avoidBrands: ['MSI'] }],
    // Chaque marque de puce va à la pièce nommée juste à côté.
    ['gpu amd cpu intel', { gpuBrand: 'amd', cpuBrand: 'intel' }],
    ['cg amd proc intel', { gpuBrand: 'amd', cpuBrand: 'intel' }],
    ['amd pour le gpu', { gpuBrand: 'amd' }],
    // « 1k2 » et « 2k € » sont des prix, pas une définition.
    ['pc a 1k2', { budget: 1200 }],
    ['1k2 max', { budget: 1200 }],
    ['pc 2k€', { budget: 2000 }],
    ['2k balles', { budget: 2000 }],
  ])('relu : %s', (text, expected) => {
    const { prefs, missed } = parseWishes(text)
    expect(prefs).toMatchObject(expected)
    expect(prefs.brands?.gpu).toBeUndefined()
    expect(prefs.resolution).toBeUndefined()
    expect(missed).toEqual([])
  })

  test.each(['corsair 4000d', 'ddr5 6000', 'ram ddr5 6000 32go', 'ddr4 3200', 'aio 360', 'ecran 27'])(
    'un nombre collé à une pièce ou une marque n’est pas un prix : %s',
    (text) => {
      const { prefs, caps } = parseWishes(text)
      expect(prefs.budget).toBeUndefined()
      expect(caps).toEqual({})
    },
  )

  // Un jeu ajouté à GAMES sans sa ligne dans GAME_WORDS ne serait jamais reconnu.
  test.each(GAMES.map((g) => g.name))('chaque jeu est reconnu par son nom : %s', (name) => {
    const { understood, missed } = parseWishes(name)
    expect([...understood, ...missed].some((s) => s.startsWith(name))).toBe(true)
  })

  test('« black ops » est un jeu, pas une couleur', () => {
    expect(parseWishes('black ops 6')).toMatchObject({ game: 'cod', understood: ['Call of Duty : Black Ops 6', 'jeux'] })
    expect(wish('black ops').color).toBeUndefined()
    expect(wish('pc black').color).toBe('noir')
  })

  test('« peu importe la marque » efface les marques retenues', () => {
    expect(wish('peu importe la marque')).toMatchObject({ brands: {}, avoidBrands: [], gpuChip: '' })
  })

  test('on ne promet jamais une marque sur une pièce qu’elle ne fait pas', () => {
    // MSI ne fait ni mémoire ni SSD dans le catalogue.
    expect(wish('ram msi').brands).toBeUndefined()
    expect(wish('ssd msi').brands).toBeUndefined()
  })
})

describe('blend', () => {
  test('ajoute une marque sans effacer les autres, et un refus retire la marque voulue', () => {
    const now = { ...DEFAULT_PREFS, brands: { board: ['MSI'] }, avoidBrands: ['Asus'] }
    expect(blend(now, { brands: { case: ['NZXT'] } })).toMatchObject({ brands: { board: ['MSI'], case: ['NZXT'] }, avoidBrands: ['Asus'] })
    expect(blend(now, { avoidBrands: ['MSI'] })).toMatchObject({ brands: {}, avoidBrands: ['Asus', 'MSI'] })
    expect(blend(now, { brands: { gpu: ['Asus'] } }).avoidBrands).toEqual([])
    expect(blend(now, { brands: {}, avoidBrands: [] })).toMatchObject({ brands: {}, avoidBrands: [] })
  })
})

describe('refroidissement liquide', () => {
  test.each([
    ['mets un watercooling', 'liquide'],
    ['je veux un water cooling', 'liquide'],
    ['un AIO 360', 'liquide'],
    ['refroidissement liquide stp', 'liquide'],
    ['pas de watercooling', 'air'],
    ['un bon ventirad', 'air'],
  ])('%s', (text, cooling) => {
    expect(parseWishes(text).prefs.cooling).toBe(cooling)
  })
})
