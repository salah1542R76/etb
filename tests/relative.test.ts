import { describe, expect, test } from 'vitest'
import { compose, customise } from '../src/core/composer'
import { findGear } from '../src/core/gear'
import { composeGear } from '../src/core/gearpicker'
import { DEFAULT_PREFS, type Category, type Gpu, type Prefs } from '../src/core/model'
import { findPart } from '../src/core/parts'
import { DEFAULT_CATEGORIES } from '../src/core/share'
import { blend, parseWishes, type Now, type Slot, type Wishes } from '../src/core/wishes'

/** Réglages seuls, sans config calculée : les réponses ne dépendent pas du catalogue. */
const bare = (patch: Partial<Prefs> = {}, categories: Category[] = DEFAULT_CATEGORIES): Now => ({ prefs: { ...DEFAULT_PREFS, ...patch }, categories })

/** La config que l'app montrerait pour ces réglages. */
const live = (patch: Partial<Prefs> = {}, seen?: (slot: Slot) => boolean): Now & { build: ReturnType<typeof compose> } => {
  const prefs = { ...DEFAULT_PREFS, ...patch }
  return { prefs, build: compose(prefs), gear: composeGear(prefs, { categories: DEFAULT_CATEGORIES }), categories: DEFAULT_CATEGORIES, seen }
}

/** Ce que donnerait la demande une fois appliquée, comme le fait l'app. */
const applied = (now: Now, w: Wishes) => {
  const prefs = { ...now.prefs, ...blend(now.prefs, w.prefs) }
  const custom = Object.fromEntries(w.parts.map((id) => [findPart(id)!.kind, id]))
  return { prefs, build: customise(prefs, custom) }
}

describe('demandes relatives, à partir des réglages par défaut', () => {
  // 1 600 € pour le PC, 900 € pour le setup, 16 Go, 1 To, couleur indifférente.
  test.each<[string, Partial<Prefs>]>([
    // Mémoire : la phrase de départ, ses variantes, l'argot et les fautes.
    ['plus de mémoire', { minRam: 32 }],
    ['Plus de mémoire', { minRam: 32 }],
    ['plus de ram', { minRam: 32 }],
    ['plus de RAM stp', { minRam: 32 }],
    ['encore plus de ram', { minRam: 32 }],
    ['un peu plus de mémoire', { minRam: 32 }],
    ['davantage de mémoire', { minRam: 32 }],
    ['augmente la ram', { minRam: 32 }],
    ['augmente la mémoire vive', { minRam: 32 }],
    ['monte la ram', { minRam: 32 }],
    ['double la ram', { minRam: 32 }],
    ['rajoute de la ram', { minRam: 32 }],
    ['ajoute des barrettes', { minRam: 32 }],
    ['plus de barrettes', { minRam: 32 }],
    ['ram en plus', { minRam: 32 }],
    ['mémoire plus grosse', { minRam: 32 }],
    ['barettes plus grosses', { minRam: 32 }],
    ['plus de memoir', { minRam: 32 }],
    ['plus de mémoir vive', { minRam: 32 }],
    ['plus de memore', { minRam: 32 }],
    ['je veux plus de mémoire', { minRam: 32 }],
    ['il me faut plus de ram', { minRam: 32 }],
    ['j’ai besoin de plus de RAM', { minRam: 32 }],
    ['mets plus de ram', { minRam: 32 }],
    ['32 Go', { minRam: 32 }],
    ['32go', { minRam: 32 }],
    ['32 GB', { minRam: 32 }],
    ['32 go de ram', { minRam: 32 }],
    ['64go', { minRam: 64 }],
    ['64 Go de RAM', { minRam: 64 }],
    ['64 giga de mémoire', { minRam: 64 }],
    ['16go', { minRam: 16 }],
    ['plus de 16 go de ram', { minRam: 32 }],
    ['plus de 32 go', { minRam: 64 }],
    // Stockage
    ['plus de stockage', { minStorage: 2000 }],
    ['plus de stokage', { minStorage: 2000 }],
    ['stockage en plus', { minStorage: 2000 }],
    ['un ssd plus gros', { minStorage: 2000 }],
    ['plus gros ssd', { minStorage: 2000 }],
    ['disque plus grand', { minStorage: 2000 }],
    ['augmente le stockage', { minStorage: 2000 }],
    ['moins de stockage', { minStorage: 500 }],
    ['2 To', { minStorage: 2000 }],
    ['2to', { minStorage: 2000 }],
    ['2 tb', { minStorage: 2000 }],
    ['1to', { minStorage: 1000 }],
    ['2000 go', { minStorage: 2000 }],
    ['500 go de stockage', { minStorage: 500 }],
    // Budget du PC
    ['moins cher', { budget: 1450 }],
    ['un peu moins cher', { budget: 1450 }],
    ['trop cher', { budget: 1450 }],
    ['c’est trop cher', { budget: 1450 }],
    ['baisse le budget', { budget: 1450 }],
    ['réduis le budget', { budget: 1450 }],
    ['baisse un peu le budget', { budget: 1450 }],
    ['moins de budget', { budget: 1450 }],
    ['plus abordable', { budget: 1450 }],
    ['économise', { budget: 1450 }],
    ['monte le budget', { budget: 1750 }],
    ['augmente le budget', { budget: 1750 }],
    ['plus de budget', { budget: 1750 }],
    ['rallonge un peu', { budget: 1750 }],
    ['+200 €', { budget: 1800 }],
    ['+200', { budget: 1800 }],
    ['+ 200 euros', { budget: 1800 }],
    ['-200 €', { budget: 1400 }],
    ['200 € de plus', { budget: 1800 }],
    ['200 € de moins', { budget: 1400 }],
    ['300 balles en plus', { budget: 1900 }],
    ['ajoute 300', { budget: 1900 }],
    ['rajoute 250 €', { budget: 1850 }],
    ['enlève 100 €', { budget: 1500 }],
    ['retire 300 balles', { budget: 1300 }],
    ['baisse de 200', { budget: 1400 }],
    ['monte de 400', { budget: 2000 }],
    ['1k de plus', { budget: 2600 }],
    ['monte à 2000', { budget: 2000 }],
    ['descends à 1200', { budget: 1200 }],
    ['budget 1800', { budget: 1800 }],
    // Budget du setup
    ['+100 € pour le setup', { gearBudget: 1000 }],
    ['le setup moins cher', { gearBudget: 800 }],
    ['périphériques moins chers', { gearBudget: 800 }],
    // Bruit, taille, lumières
    ['plus silencieux', { quiet: true }],
    ['moins bruyant', { quiet: true }],
    ['moins de bruit', { quiet: true }],
    ['qu’il fasse moins de bruit', { quiet: true }],
    ['plus petit', { compact: true }],
    ['plus compact', { compact: true }],
    ['moins encombrant', { compact: true }],
    ['qui prend moins de place', { compact: true }],
    ['plus grand boîtier', { compact: false }],
    ['pas compact', { compact: false }],
    ['plus de lumières', { rgb: 'oui' }],
    ['plus de rgb', { rgb: 'oui' }],
    ['plus de leds', { rgb: 'oui' }],
    ['moins de rgb', { rgb: 'non' }],
    ['moins de lumières', { rgb: 'non' }],
    ['enlève les leds', { rgb: 'non' }],
    ['retire le rgb', { rgb: 'non' }],
    ['vire le rgb', { rgb: 'non' }],
    ['je ne veux plus de rgb', { rgb: 'non' }],
    ['moins lumineux', { rgb: 'non' }],
    // Couleur
    ['change de couleur', { color: 'blanc' }],
    ['pareil mais en blanc', { color: 'blanc' }],
    ['pareil mais en blance', { color: 'blanc' }],
    ['tout en noir', { color: 'noir' }],
    // Écran
    ['plus grand écran', { screen: { inches: 27 } }],
    ['un écran plus grand', { screen: { inches: 27 } }],
    ['écran 27 pouces', { screen: { inches: 27 } }],
    ['écran 32"', { screen: { inches: 32 } }],
    ['un 34 pouces', { screen: { inches: 34 } }],
    ['écran OLED', { screen: { oled: true } }],
    // Sans fil
    ['clavier sans fil', { wireless: true }],
    ['casque sans fil', { wireless: true }],
    ['souris sans fil', { wireless: true }],
    // Synonymes et fautes sur les pièces
    ['carte grafique nvidia', { gpuBrand: 'nvidia' }],
    ['carte graph amd', { gpuBrand: 'amd' }],
    ['cg nvidia', { gpuBrand: 'nvidia' }],
    ['procceseur intel', { cpuBrand: 'intel' }],
    ['proco amd', { cpuBrand: 'amd' }],
    ['cpu intel', { cpuBrand: 'intel' }],
    // Combinaisons
    ['plus de mémoire et moins cher', { minRam: 32, budget: 1450 }],
    ['plus de ram, 2 to et en blanc', { minRam: 32, minStorage: 2000, color: 'blanc' }],
    ['plus silencieux, plus petit et sans rgb', { quiet: true, compact: true, rgb: 'non' }],
    ['64 go de ram, 2 to de ssd, écran 27 pouces', { minRam: 64, minStorage: 2000, screen: { inches: 27 } }],
    ['plus de stockage et +300 €', { minStorage: 2000, budget: 1900 }],
    ['moins cher mais plus de memoir', { minRam: 32, budget: 1450 }],
    ['32 go, 1to, 850w, pas de rgb', { minRam: 32, minStorage: 1000, rgb: 'non' }],
  ])('%s', (text, expected) => {
    const w = parseWishes(text, bare())
    expect(w.prefs).toMatchObject(expected)
    expect(w.understood.length).toBeGreaterThan(0)
  })

  test.each<[string, string[]]>([
    ['plus de mémoire', ['mémoire : 32 Go']],
    ['plus de stockage', ['stockage : 2 To']],
    ['moins de stockage', ['stockage : 500 Go']],
    ['moins cher', ['budget PC : 1450 €']],
    ['+200 €', ['budget PC : 1800 €']],
    ['le setup moins cher', ['budget setup : 800 €']],
    ['change de couleur', ['couleur : blanc']],
    ['remets par défaut', ['tout remis par défaut']],
    ['pour mon fils', ['pour ton fils']],
    ['pour ma fille', ['pour ta fille']],
    ['c’est pour ma sœur', ['pour ta sœur']],
    ['ajoute une webcam', ['ajouté : webcam']],
    ['un micro', ['déjà dans ton setup : micro']],
    ['sans casque', ['retiré : casque']],
    ['casque', ['déjà dans ton setup : casque']],
    ['alim 850w', ['alimentation : 850 W au moins']],
    ['clavier mécanique', ['clavier mécanique']],
    ['chaise ergonomique', ['chaise ergonomique']],
  ])('ce qui est compris se lit en clair : %s', (text, chips) => {
    expect(parseWishes(text, bare()).understood).toEqual(expect.arrayContaining(chips))
  })

  test.each<[string, string]>([
    ['moins de mémoire', 'déjà le plus petit'],
    ['moins de ram', 'déjà le plus petit'],
    ['4 To', 'le catalogue va de 500 Go à 2 To'],
    ['écran 144 Hz', 'pas de tri par fréquence'],
    ['écran 165hz', 'pas de tri par fréquence'],
    ['autre marque', 'dis pour quelle pièce'],
    ['alimentation 2000 W', 'le catalogue va jusqu'],
    ['garde la carte graphique', 'rien de choisi'],
    ['meilleure carte graphique', 'rien de choisi'],
  ])('ce qui ne peut pas se faire est dit, avec la raison : %s', (text, reason) => {
    const { missed } = parseWishes(text, bare())
    expect(missed.join(' ')).toContain(reason)
  })
})

describe('demandes relatives selon l’état de départ', () => {
  test.each<[Partial<Prefs>, string, Partial<Prefs>]>([
    [{ minRam: 32 }, 'plus de mémoire', { minRam: 64 }],
    [{ minRam: 32 }, 'moins de mémoire', { minRam: 16 }],
    [{ minRam: 64 }, 'moins de ram', { minRam: 32 }],
    [{ minStorage: 2000 }, 'moins de stockage', { minStorage: 1000 }],
    [{ minStorage: 500 }, 'plus de stockage', { minStorage: 1000 }],
    [{ budget: 1000 }, 'moins cher', { budget: 900 }],
    [{ budget: 3000 }, 'moins cher', { budget: 2700 }],
    [{ budget: 400 }, 'moins cher', { budget: 350 }],
    [{ budget: 19900 }, '+500 €', { budget: 20000 }],
    [{ color: 'blanc' }, 'change de couleur', { color: 'noir' }],
    [{ color: 'noir' }, 'autre couleur', { color: 'blanc' }],
    [{ screen: { inches: 27 } }, 'plus grand écran', { screen: { inches: 32 } }],
    [{ screen: { inches: 27 } }, 'plus petit écran', { screen: { inches: 24 } }],
    [{ gearBudget: 500 }, '+100 € pour le setup', { gearBudget: 600 }],
  ])('%o puis « %s »', (patch, text, expected) => {
    expect(parseWishes(text, bare(patch)).prefs).toMatchObject(expected)
  })

  test('au plus haut ou au plus bas, on le dit au lieu de ne rien faire', () => {
    expect(parseWishes('plus de mémoire', bare({ minRam: 64 })).missed.join()).toContain('64 Go, c’est déjà le plus grand'.replace('’', "'"))
    expect(parseWishes('plus de stockage', bare({ minStorage: 2000 })).missed.join()).toContain('2 To')
    expect(parseWishes('plus grand écran', bare({ screen: { inches: 49 } })).missed.join()).toContain('49 pouces')
  })

  test('sous le minimum, le budget ne bouge pas et on le dit', () => {
    const w = parseWishes('-500 €', bare({ budget: 300 }))
    expect(w.prefs.budget).toBeUndefined()
    expect(w.missed.join()).toContain('300 €')
  })

  test('« plus petit écran » ne rend pas le PC compact', () => {
    expect(parseWishes('plus petit écran', bare({ screen: { inches: 27 } })).prefs.compact).toBeUndefined()
  })

  test('« plus de fps » sur une config esport ne la repasse pas en jeux', () => {
    expect(parseWishes('plus de fps', live({ usage: 'esport' })).prefs.usage).toBeUndefined()
  })

  test('« remets par défaut » repart des réglages de départ, puis applique le reste', () => {
    const w = parseWishes('remets par défaut, 32 go et +200 €', bare({ budget: 3000, minRam: 64 }))
    expect(w.reset).toBe(true)
    expect(w.prefs).toMatchObject({ minRam: 32, budget: 1800 })
    for (const text of ['réinitialise', 'recommence', 'remets tout à zéro', 'reset', 'remets par défaut mais en blanc']) expect(parseWishes(text, bare()).reset).toBe(true)
  })

  test('accessoires : ajoutés s’ils manquent, retirés s’ils sont refusés', () => {
    // Le micro est déjà dans le setup par défaut : seule la webcam s'ajoute.
    expect(parseWishes('il me faut un micro et une webcam', bare())).toMatchObject({ add: ['webcam'], drop: [] })
    expect(parseWishes('il me faut un micro', bare({}, ['ecran'])).add).toEqual(['micro'])
    expect(parseWishes('des enceintes', bare()).add).toEqual(['enceintes'])
    expect(parseWishes('une lampe', bare()).add).toEqual(['lampe'])
    expect(parseWishes('pas de bureau', bare()).drop).toEqual(['bureau'])
    expect(parseWishes('enlève le tapis', bare()).drop).toEqual(['tapis'])
    expect(parseWishes('retire la chaise', bare()).drop).toEqual(['chaise'])
    // Le refus d'une marque n'enlève pas l'accessoire.
    expect(parseWishes('pas de clavier razer', bare())).toMatchObject({ drop: [], prefs: { avoidBrands: ['Razer'] } })
    // Un casque avec micro n'ajoute pas de micro de bureau ; « micro ATX » est un format.
    expect(parseWishes('un casque avec micro', bare()).add).toEqual([])
    expect(parseWishes('micro atx', bare()).add).toEqual([])
    // « Pour le bureau » parle du travail.
    expect(parseWishes('un pc pour le bureau', bare({}, ['ecran'])).add).toEqual([])
  })

  test('clavier mécanique, chaise et souris ergonomiques : un article qui répond vraiment', () => {
    const facts = (id: string) => findGear(id)!.facts.join(' ').toLowerCase()
    const keyboard = parseWishes('un clavier meca', bare()).gear
    expect(keyboard).toHaveLength(1)
    expect(facts(keyboard[0]!)).toContain('mécanique')
    const chair = parseWishes('fauteuil de bureau', bare()).gear
    expect(chair).toHaveLength(1)
    expect(facts(chair[0]!)).not.toContain('baquet')
    const mouse = parseWishes('souris verticale', bare()).gear
    expect(facts(mouse[0]!)).toMatch(/ergonomique|verticale/)
  })

  test('sans contexte, rien ne change pour les anciennes phrases', () => {
    // Le parseur sans config se comporte comme avant pour les phrases absolues.
    expect(parseWishes('1500 € pour le pc et 600 € pour le setup').prefs).toEqual({ budget: 1500, gearBudget: 600 })
    expect(parseWishes('32 go de ram et 2 to de stockage').prefs).toEqual({ minRam: 32, minStorage: 2000 })
  })
})

describe('demandes relatives sur une vraie config', () => {
  test.each([700, 1000, 1600, 2500, 4000])('« plus de mémoire » à %i € : la config montrée a plus de mémoire', (budget) => {
    const now = live({ budget })
    const before = now.build.parts.ram.gb
    const w = parseWishes('plus de mémoire', now)
    if (before === 64) {
      expect(w.missed.join()).toContain('64 Go')
      return
    }
    const after = applied(now, w).build
    expect(after.parts.ram.gb).toBeGreaterThan(before)
    expect(w.understood).toContain(`mémoire : ${after.parts.ram.gb} Go`)
    // Le budget suit le surcoût de la mémoire, et la config tient dedans.
    expect(after.total).toBeLessThanOrEqual(w.prefs.budget ?? now.prefs.budget)
  })

  test('« moins de mémoire » quand la config a déjà plus que le minimum : des barrettes plus petites', () => {
    const now = live({ budget: 2500 })
    expect(now.build.parts.ram.gb).toBeGreaterThan(16)
    const w = parseWishes('moins de mémoire', now)
    expect(applied(now, w).build.parts.ram.gb).toBeLessThan(now.build.parts.ram.gb)
  })

  test('une mémoire masquée ne sert pas de point de départ, et ne se devine pas dans la réponse', () => {
    const hidden = live({ budget: 2500 }, (kind) => kind === 'gpu' || kind === 'cpu')
    expect(hidden.build.parts.ram.gb).toBe(32)
    const w = parseWishes('plus de mémoire', hidden)
    // On part du minimum demandé (16 Go), pas des 32 Go qu'on ne voit pas.
    expect(w.prefs.minRam).toBe(32)
    expect(w.parts).toEqual([])
    expect(w.understood).toEqual(['mémoire : 32 Go'])
  })

  test('« garde la carte graphique et le processeur » pose les pièces actuelles', () => {
    const now = live()
    const w = parseWishes('garde la carte graphique et le processeur, plus de mémoire', now)
    expect(w.parts).toEqual(expect.arrayContaining([now.build.parts.gpu.id, now.build.parts.cpu.id]))
    expect(w.parts).not.toContain(now.build.parts.ram.id)
    expect(w.prefs.minRam).toBe(32)
  })

  test('« on garde l’écran » garde l’écran actuel du setup', () => {
    const now = live()
    const screen = now.gear!.lines.find((l) => l.category === 'ecran')!.item.id
    expect(parseWishes('on garde l’écran', now).gear).toEqual([screen])
  })

  test.each(['meilleure carte graphique', 'une cg plus puissante', 'carte grafique plus puissante', 'gpu plus puissant', 'plus puissant', 'plus de fps'])(
    '« %s » : une puce au-dessus, et le budget qui la paie',
    (text) => {
      const now = live({ budget: 1000 })
      const w = parseWishes(text, now)
      const after = applied(now, w).build
      expect(after.parts.gpu.game).toBeGreaterThan(now.build.parts.gpu.game)
      expect(w.prefs.budget!).toBeGreaterThan(now.prefs.budget)
      expect(after.total).toBeLessThanOrEqual(w.prefs.budget!)
    },
  )

  test('« meilleur processeur » : un processeur plus rapide en jeu', () => {
    const now = live({ budget: 900, usage: 'esport' })
    const w = parseWishes('meilleur proco', now)
    expect(applied(now, w).build.parts.cpu.game).toBeGreaterThan(now.build.parts.cpu.game)
  })

  test('« plus de fps » en esport avec le meilleur processeur : la carte graphique monte à la place', () => {
    const now = live({ budget: 1600, usage: 'esport' })
    const w = parseWishes('plus de fps', now)
    const after = applied(now, w).build
    expect(after.parts.gpu.game > now.build.parts.gpu.game || after.parts.cpu.game > now.build.parts.cpu.game).toBe(true)
    expect(w.missed).toEqual([])
  })

  test('« autre marque de carte graphique » passe de Nvidia à AMD ou l’inverse', () => {
    const now = live()
    const w = parseWishes('autre marque de carte graphique', now)
    expect(w.prefs.gpuBrand).toBe((now.build.parts.gpu as Gpu).vendor === 'nvidia' ? 'amd' : 'nvidia')
  })

  test('« autre marque de boîtier » pose un boîtier d’une autre marque, mais rien sur un boîtier masqué', () => {
    const now = live()
    const w = parseWishes('autre marque de boîtier', now)
    expect(findPart(w.parts[0]!)!.brand).not.toBe(now.build.parts.case.brand)
    // Poser un boîtier choisi à partir du boîtier masqué le ferait apparaître dans l'adresse.
    const hidden = parseWishes('autre marque de boitier', { ...now, seen: (k) => k === 'gpu' || k === 'cpu' })
    expect(hidden).toMatchObject({ understood: [], parts: [] })
    expect(hidden.missed.join()).toContain('débloque ton PC')
  })

  test('« plus grand écran » part de l’écran du setup', () => {
    const now = live()
    const inches = now.gear!.lines.find((l) => l.category === 'ecran')!.item.shape.inches!
    const w = parseWishes('écran plus grand', now)
    if (w.prefs.screen) expect(w.prefs.screen.inches!).toBeGreaterThan(inches)
    else expect(w.missed.join()).toContain(`${inches} pouces`)
  })

  test('« alim 850w » sur une config plus faible pose une alimentation assez forte', () => {
    const now = live({ budget: 700 })
    const w = parseWishes('alim 850w', now)
    if (now.build.parts.psu.watts < 850) {
      const psu = findPart(w.parts[0]!)!
      expect(psu.kind === 'psu' && psu.watts >= 850).toBe(true)
    } else expect(w.parts).toEqual([])
  })
})

describe('corrections de la relecture', () => {
  /** Ce qu'un visiteur voit sans rien débloquer : la carte graphique, le processeur, l'écran et la chaise. */
  const sample = (slot: Slot) => ['gpu', 'cpu', 'ecran', 'chaise'].includes(slot)

  test.each(['garde le boîtier', 'garde l’alim', 'garde la ram et le ssd', 'autre marque de ram', 'alim 1000w', 'garde le clavier et la souris', 'clavier mécanique', 'autre marque de souris', 'un clavier meca'])(
    'masqué : « %s » ne pose aucune pièce ni aucun accessoire, et le dit',
    (text) => {
      const w = parseWishes(text, live({}, sample))
      expect(w.parts).toEqual([])
      expect(w.gear).toEqual([])
      expect(w.missed.join()).toMatch(/débloque ton (?:PC|setup)/)
    },
  )

  test('masqué : garder la carte graphique ou l’écran, qu’on voit, reste possible', () => {
    const now = live({}, sample)
    expect(parseWishes('garde la carte graphique', now).parts).toEqual([now.build.parts.gpu.id])
    expect(parseWishes('garde l’écran', now).gear).toHaveLength(1)
  })

  test.each(['rtx 5090 32 go', 'carte graphique 16 go', 'carte graphique 32 go', '16 go de vram', 'plus de 16 go de vram', 'RTX 5060 Ti 16 Go', 'une 5070 ti 16 go', 'gpu 16gb', '16 go de gddr7', 'plus de mémoire vidéo'])(
    '« %s » : la mémoire de la carte graphique, pas celle du PC',
    (text) => {
      const w = parseWishes(text, live())
      expect(w.prefs.minRam).toBeUndefined()
      expect(w.parts.map((id) => findPart(id)!.kind)).not.toContain('ram')
      expect(w.understood.join()).not.toContain('mémoire')
    },
  )

  test.each<[string, number]>([
    ['rtx 5070 et 32 go de ram', 32],
    ['RTX 5060 Ti 16 Go, 64 Go de RAM', 64],
    ['une 5070, 32 go', 32],
    ['carte graphique nvidia et 32 go de ddr5', 32],
  ])('« %s » : la mémoire du PC reste lue à côté de la carte graphique', (text, gb) => {
    expect(parseWishes(text).prefs.minRam).toBe(gb)
  })

  test.each(['32 Go au lieu des 16 par défaut', 'garde le boitier par défaut', 'le reset du bios', 'recommence avec 1500 €', 'les réglages par défaut me vont', 'par défaut c’est quoi la ram ?'])(
    '« %s » ne remet rien à zéro',
    (text) => {
      expect(parseWishes(text, live()).reset).toBe(false)
    },
  )

  test('« 32 Go au lieu des 16 par défaut » garde les réglages et monte la mémoire', () => {
    const w = parseWishes('32 Go au lieu des 16 par défaut', bare({ budget: 2500, color: 'blanc' }))
    expect(w).toMatchObject({ reset: false, prefs: { minRam: 32 } })
    expect(w.understood).not.toContain('tout remis par défaut')
  })

  test.each(['remets tout par défaut', 'remets tout à zéro', 'réinitialise tout', 'recommence tout', 'recommence à zéro', 'repars de zéro', 'efface tout', 'tous les réglages par défaut', 'reset', 'recommence !'])(
    '« %s » remet tout par défaut',
    (text) => {
      expect(parseWishes(text, live()).reset).toBe(true)
    },
  )

  test.each(['pas plus cher', 'je veux pas plus cher', 'surtout pas plus cher', 'mais pas plus cher', 'même budget'])('« %s » ne monte pas le budget', (text) => {
    const w = parseWishes(text, live())
    expect(w.prefs.budget).toBeUndefined()
    expect(w.understood).toContain('budget PC gardé à 1600 €')
  })

  test('« plus cher » sans négation monte toujours le budget', () => {
    expect(parseWishes('un peu plus cher', bare()).prefs.budget).toBe(1750)
  })

  test.each<[string, number]>([
    ['plus de mémoire et moins cher', 1450],
    ['plus de stockage et moins cher', 1450],
    ['plus de puissance mais pas plus cher', 1600],
    ['plus de mémoire, pas plus cher', 1600],
    ['plus de ram mais -100 €', 1500],
  ])('« %s » : le budget demandé passe avant le surcoût, et on le dit', (text, budget) => {
    const now = live()
    const w = parseWishes(text, now)
    expect(w.prefs.budget ?? now.prefs.budget).toBe(budget)
    const chip = w.understood.find((u) => u.startsWith('budget PC'))!
    expect(chip).toContain(`${budget} €`)
    expect(chip).toContain("fait baisser d'autres pièces")
  })

  test('depuis le 7800X3D en jeu, le cran au-dessus est le 9800X3D, pas le 9900X3D plus lent et plus cher', () => {
    const now = live({ budget: 5000, usage: 'jeux' })
    const build = customise(now.prefs, { cpu: 'cpu-7800x3d' })
    expect(build.parts.gpu.chip).toBe('RTX 5090')
    const w = parseWishes('plus puissant', { ...now, build })
    expect(w.parts).toContain('cpu-9800x3d')
    expect(w.understood).toContain(`processeur : ${findPart('cpu-9800x3d')!.name}`)
    expect(parseWishes('processeur plus puissant', { ...now, build }).parts).toEqual(['cpu-9800x3d'])
  })
})
