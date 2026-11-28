import { describe, expect, test } from 'vitest'
import { issues } from '../src/core/compat'
import { compose } from '../src/core/composer'
import { SECTIONS, fingerprint } from '../src/core/credits'
import { FINISHES, STYLE_PREFS, finishReserve, pickFinish, startStyle } from '../src/core/finish'
import { GEAR, gearOf } from '../src/core/gear'
import { composeGear, hzStep, pickGear, ratioOf, screenMisses } from '../src/core/gearpicker'
import { DEFAULT_PREFS, HZ_STEPS, KINDS, PANELS, STYLES, type Prefs, type Style } from '../src/core/model'
import { part } from '../src/core/parts'
import { fitText, gamesFor, screenFit } from '../src/core/refresh'
import { DEFAULT_STATE, decodeState, encodeState } from '../src/core/share'

const prefs = (p: Partial<Prefs> = {}): Prefs => ({ ...DEFAULT_PREFS, ...p })
const styled = (style: Style, p: Partial<Prefs> = {}): Prefs => prefs({ aesthetic: true, style, ...STYLE_PREFS[style], ...p })

describe('empreintes déjà payées', () => {
  test('les réglages par défaut gardent exactement leurs empreintes d’avant (valeurs figées)', () => {
    expect(fingerprint(DEFAULT_PREFS, 'pc')).toBe('2b7qp2lf620')
    expect(fingerprint(DEFAULT_PREFS, 'peripheriques')).toBe('1tuto4ict64')
  })

  test('une config enregistrée avant l’ajout (sans les nouveaux champs) garde ses empreintes', () => {
    const { aesthetic: _a, style: _s, ...old } = DEFAULT_PREFS
    for (const s of SECTIONS) expect(fingerprint(old as Prefs, s), s).toBe(fingerprint(DEFAULT_PREFS, s))
    const blanc = prefs({ budget: 2000, color: 'blanc', rgb: 'oui' })
    const { aesthetic: _b, style: _t, ...oldBlanc } = blanc
    for (const s of SECTIONS) expect(fingerprint(oldBlanc as Prefs, s), s).toBe(fingerprint(blanc, s))
  })

  test('un style choisi sans priorité à l’esthétique ne change rien, ni un écran vide ou des filtres effacés', () => {
    for (const s of SECTIONS) {
      expect(fingerprint(prefs({ style: 'gaming' }), s)).toBe(fingerprint(DEFAULT_PREFS, s))
      expect(fingerprint(prefs({ screen: { hz: undefined, oled: false, priceMax: undefined } }), s)).toBe(fingerprint(DEFAULT_PREFS, s))
    }
  })

  test('l’esthétique change toutes les empreintes ; les filtres d’écran seulement celle des périphériques', () => {
    for (const s of SECTIONS) expect(fingerprint(styled('premium'), s), s).not.toBe(fingerprint(DEFAULT_PREFS, s))
    expect(fingerprint(styled('rgb'), 'pc')).not.toBe(fingerprint(styled('premium'), 'pc'))
    const hz = prefs({ screen: { hz: 240 } })
    expect(fingerprint(hz, 'peripheriques')).not.toBe(fingerprint(DEFAULT_PREFS, 'peripheriques'))
    expect(fingerprint(hz, 'pc')).toBe(fingerprint(DEFAULT_PREFS, 'pc'))
    expect(fingerprint(hz, 'confort')).toBe(fingerprint(DEFAULT_PREFS, 'confort'))
  })

  test('le serveur relit l’adresse et retrouve la même empreinte que le navigateur', () => {
    const p = styled('blanc', { screen: { hz: 360, ms: 1, panel: 'oled', ratio: '21:9', inches: 27, priceMin: 300, priceMax: 700, curved: true } })
    const back = decodeState(encodeState({ ...DEFAULT_STATE, prefs: p })).prefs
    expect(back.aesthetic).toBe(true)
    expect(back.style).toBe('blanc')
    expect(back.screen).toEqual(p.screen)
    for (const s of SECTIONS) expect(fingerprint(back, s), s).toBe(fingerprint(p, s))
  })

  test('les réglages par défaut n’ajoutent rien à l’adresse, et une valeur inconnue est ignorée', () => {
    expect(encodeState(DEFAULT_STATE)).toBe('')
    const odd = decodeState('ae=oui&lk=rose&eh=145&ep=plasma&er=4:3&e1=-5')
    expect(odd.prefs.aesthetic).toBe(false)
    expect(odd.prefs.style).toBe('noir')
    expect(odd.prefs.screen).toEqual({})
  })
})

describe('priorité à l’esthétique dans le PC', () => {
  test('éteinte, le style ne change aucune pièce', () => {
    for (const budget of [800, 1600]) {
      const a = compose(prefs({ budget }))
      const b = compose(prefs({ budget, style: 'gaming' }))
      expect(KINDS.map((k) => b.parts[k].id)).toEqual(KINDS.map((k) => a.parts[k].id))
    }
  })

  test.each(STYLES)('style %s : compatible, finitions comprises dans le budget', (style) => {
    for (const budget of [700, 1200, 2500]) {
      const p = styled(style, { budget })
      const b = compose(p)
      expect(issues(b.parts), `${style} ${budget}`).toEqual([])
      const extra = pickFinish(b.parts, p, budget - b.total).reduce((n, l) => n + l.price, 0)
      if (b.missing === 0) expect(b.total + extra, `${style} ${budget}`).toBeLessThanOrEqual(budget)
    }
  })

  test('elle change le classement, pas seulement un filtre : plus de pièces visibles assorties, vitres et lumières', () => {
    const visible = ['case', 'gpu', 'cooler', 'board', 'ram'] as const
    const white = (p: Prefs) => visible.filter((k) => compose(p).parts[k].look === 'blanc').length
    // La couleur seule suit déjà la carte graphique : l'esthétique ne doit jamais faire moins bien, et habiller les cinq pièces visibles.
    expect(white(styled('blanc', { budget: 2500 }))).toBeGreaterThanOrEqual(white(prefs({ budget: 2500, color: 'blanc' })))
    expect(white(styled('blanc', { budget: 2500 }))).toBe(visible.length)
    const lit = (p: Prefs) => visible.filter((k) => compose(p).parts[k].rgb).length
    expect(lit(styled('gaming', { budget: 1600 }))).toBeGreaterThan(lit(prefs({ budget: 1600, color: 'noir', rgb: 'oui' })))
  })

  test('sobre : moins de lumières qu’en Full RGB, et un boîtier jamais sans vitre ni bois quand l’esthétique compte', () => {
    const lit = (p: Prefs) => (['case', 'gpu', 'cooler', 'board', 'ram'] as const).filter((k) => compose(p).parts[k].rgb).length
    expect(lit(styled('sobre', { budget: 1600 }))).toBeLessThan(lit(styled('rgb', { budget: 1600 })))
  })

  test('gaming à 1600 € : refroidissement liquide avec écran sur la pompe et mémoire lumineuse', () => {
    const b = compose(styled('gaming', { budget: 1600 }))
    expect(b.parts.cooler.type).toBe('aio')
    expect(b.parts.ram.rgb).toBe(true)
  })
})

describe('cocher l’esthétique', () => {
  // Ce que fait la case : seulement aesthetic et le style de départ, jamais la couleur ni les lumières.
  const tick = (p: Prefs): Prefs => ({ ...p, aesthetic: true, style: startStyle(p) })

  test('une config blanche reste blanche, ses lumières aussi, et le style suit', () => {
    const blanc = tick(prefs({ color: 'blanc', rgb: 'oui' }))
    expect([blanc.color, blanc.rgb, blanc.style]).toEqual(['blanc', 'oui', 'blanc'])
    expect(tick(prefs({ color: 'blanc' })).color).toBe('blanc')
  })

  test('le style de départ suit les choix faits, sinon garde le style en place', () => {
    expect(startStyle(prefs({ rgb: 'oui' }))).toBe('rgb')
    expect(startStyle(prefs({ color: 'noir' }))).toBe('noir')
    expect(startStyle(prefs({ rgb: 'non' }))).toBe('sobre')
    expect(startStyle(prefs({ style: 'gaming', ...STYLE_PREFS.gaming }))).toBe('gaming')
    expect(startStyle(DEFAULT_PREFS)).toBe(DEFAULT_PREFS.style)
  })
})

describe('finitions', () => {
  test('rien de réservé ni proposé sans esthétique', () => {
    expect(finishReserve(prefs({ budget: 3000 }))).toBe(0)
    const b = compose(prefs())
    expect(pickFinish(b.parts, prefs(), 500)).toEqual([])
  })

  test('la réserve ne dépasse jamais 8 % du budget, et le style sobre ne prend pas de ventilateurs lumineux', () => {
    for (const budget of [300, 500, 900, 2000]) for (const style of STYLES) expect(finishReserve(styled(style, { budget }))).toBeLessThanOrEqual(budget * 0.08)
    expect(finishReserve(styled('sobre', { budget: 2000 }))).toBe(FINISHES.find((f) => f.kind === 'cables')!.offers.amazon!.price)
  })

  test('des ventilateurs seulement quand le boîtier n’en fournit pas trois lumineux, de sa couleur', () => {
    const parts = compose(prefs({ budget: 1600 })).parts
    const plain = { ...parts, case: part('case-pb501', 'case') }
    const lit = { ...parts, case: part('case-3500x', 'case') }
    const white = { ...parts, case: part('case-3000d-w', 'case') }
    const p = styled('rgb', { budget: 1600 })
    expect(pickFinish(plain, p, 200).map((l) => l.item.id)).toEqual(['fin-cables', 'fin-fans-noir'])
    expect(pickFinish(lit, p, 200).map((l) => l.item.id)).toEqual(['fin-cables'])
    expect(pickFinish(white, p, 200).map((l) => l.item.id)).toEqual(['fin-cables', 'fin-fans-blanc'])
    expect(pickFinish(plain, p, 40).map((l) => l.item.id)).toEqual(['fin-cables'])
    expect(pickFinish(plain, p, 10)).toEqual([])
  })
})

describe('esthétique dans le setup', () => {
  test('gaming préfère les périphériques lumineux, sobre les évite', () => {
    const lit = (p: Prefs) => ([['clavier', 90], ['souris', 50], ['casque', 90]] as const).filter(([c, budget]) => pickGear(c, budget, p)[0]!.item.rgb).length
    const neuf = { stores: ['amazon' as const] }
    expect(lit(styled('gaming', neuf))).toBe(3)
    expect(lit(styled('sobre', neuf))).toBe(0)
    expect(lit(prefs(neuf))).toBeGreaterThan(0)
  })
})

describe('écran précis', () => {
  const screens = gearOf('ecran')

  test('chaque cran de fréquence sauf 75 Hz a au moins un écran, et chaque dalle aussi', () => {
    for (const hz of HZ_STEPS.filter((h) => h !== 75)) expect(screens.some((g) => g.shape.hz !== undefined && hzStep(g.shape.hz) === hz), `${hz} Hz`).toBe(true)
    for (const panel of PANELS) expect(screens.some((g) => g.shape.panel === panel), panel).toBe(true)
  })

  test('chaque écran a sa fréquence et sa dalle ; un temps de réponse, quand il est donné, est un nombre positif', () => {
    for (const g of screens) {
      expect(g.shape.hz, g.id).toBeGreaterThanOrEqual(60)
      expect(PANELS, g.id).toContain(g.shape.panel)
      if (g.shape.ms !== undefined) expect(g.shape.ms, g.id).toBeGreaterThan(0)
    }
    expect(GEAR.filter((g) => g.category !== 'ecran' && g.shape.hz)).toEqual([])
  })

  test('les crans : 260 Hz tombe dans 240, 350 dans 280, 360 et plus dans 360', () => {
    expect([hzStep(260), hzStep(350), hzStep(360), hzStep(500), hzStep(144), hzStep(50)]).toEqual([240, 280, 360, 360, 144, 0])
  })

  test.each([
    [{ hz: 360 }, 'ecran-g60sd'],
    [{ hz: 60 }, 'ecran-27up850'],
    [{ hz: 120 }, 'ecran-s2725qs'],
    [{ panel: 'tn' }, 'ecran-xl2546x'],
    [{ panel: 'miniled' }, 'ecran-q27g3xmn'],
    [{ ratio: '32:9' }, 'ecran-g91sd'],
  ] as const)('le filtre %o choisit %s', (screen, id) => {
    const [first] = pickGear('ecran', 2000, prefs({ screen }))
    expect(first!.item.id).toBe(id)
  })

  test('75 Hz : aucun écran au catalogue, le choix se fait quand même et l’écart est dit', () => {
    const [first] = pickGear('ecran', 2000, prefs({ screen: { hz: 75 } }))
    expect(first).toBeDefined()
    expect(screenMisses(first!.item, first!.offer.price, { hz: 75 })).toEqual(['75 Hz'])
  })

  test('les filtres se cumulent et l’écran choisi les respecte tous quand c’est possible', () => {
    const screen = { hz: 240, panel: 'oled', ratio: '16:9', priceMax: 1000 } as const
    const gear = composeGear(prefs({ gearBudget: 2000, screen }), { categories: ['ecran'] })
    const line = gear.lines[0]!
    expect(line.item.shape.panel).toBe('oled')
    expect(hzStep(line.item.shape.hz!)).toBe(240)
    expect(ratioOf(line.item)).toBe('16:9')
    expect(line.price).toBeLessThanOrEqual(1000)
    expect(screenMisses(line.item, line.price, screen)).toEqual([])
  })

  test('sans écran qui coche tout, on garde le plus proche et on dit ce qui manque', () => {
    const screen = { panel: 'tn', ratio: '21:9' } as const
    const [first] = pickGear('ecran', 2000, prefs({ screen }))
    expect(first!.item.shape.panel).toBe('tn')
    expect(screenMisses(first!.item, first!.offer.price, screen)).toEqual(['21:9'])
  })

  test('un écran imposé à la main reste, même hors des filtres', () => {
    const gear = composeGear(prefs({ gearBudget: 2000, screen: { hz: 360 } }), { categories: ['ecran'], custom: { ecran: 'ecran-24g411' } })
    expect(gear.lines[0]!.item.id).toBe('ecran-24g411')
  })
})

describe('l’écran face au PC', () => {
  const parts = compose(prefs({ budget: 1600, usage: 'esport', resolution: '1080p' })).parts

  test('une phrase par jeu, avec une fourchette d’images par seconde comparée aux Hz', () => {
    const fits = screenFit(parts, 240, '1080p', gamesFor('esport', []))
    const cs2 = fits.find((f) => f.game.id === 'cs2')!
    expect(cs2.est).toBeDefined()
    expect(cs2.quality).toBe('bas')
    const { line } = fitText(cs2)
    expect(line).toMatch(/^240 Hz : ton PC fait environ \d+ à \d+ images par seconde sur Counter-Strike 2 en 1080p bas\.$/)
    expect(['oui', 'presque', 'non']).toContain(cs2.uses)
  })

  test('honnête sans mesure : Valorant n’a pas de chiffre', () => {
    const valorant = screenFit(parts, 240, '1080p', gamesFor('esport', [])).find((f) => f.game.id === 'valorant')!
    expect(valorant.uses).toBe('inconnu')
    expect(fitText(valorant).line).toBe('Valorant : donnée indisponible')
  })

  test('un écran de 60 Hz est toujours exploité par un PC qui fait plus, un 360 Hz pas forcément', () => {
    const [cs2] = screenFit(parts, 60, '1080p', gamesFor('esport', ['cs2']))
    expect(cs2!.uses).toBe('oui')
    const [heavy] = screenFit(parts, 360, '4k', gamesFor('jeux', ['cyberpunk']))
    expect(heavy!.uses).toBe('non')
    expect(fitText(heavy!).verdict).toMatch(/n’exploite pas tout l’écran/)
  })

  test('le jeu choisi passe en premier, sans doublon, trois jeux au plus', () => {
    expect(gamesFor('jeux', ['cs2', 'cs2', null, 'fortnite', 'cyberpunk', 'gta5']).map((g) => g.id)).toEqual(['cs2', 'fortnite', 'cyberpunk'])
    expect(gamesFor('jeux', [null]).map((g) => g.id)).toEqual(['cyberpunk', 'fortnite', 'cs2'])
  })

  test('sans carte graphique dédiée, pas de chiffre', () => {
    const office = compose(prefs({ usage: 'bureau', budget: 600 })).parts
    expect(office.gpu.vendor).toBe('integre')
    expect(screenFit(office, 144, '1080p', gamesFor('esport', [])).every((f) => f.uses === 'inconnu')).toBe(true)
  })
})
