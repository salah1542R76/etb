import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { customise, unmet } from '../src/core/composer'
import { issues } from '../src/core/compat'
import { estimate } from '../src/core/fps'
import { game } from '../src/core/games'
import { composeGear, hzStep } from '../src/core/gearpicker'
import { DEFAULT_PREFS, type Prefs } from '../src/core/model'
import { PRESETS, claimText } from '../src/core/presets'
import { DEFAULT_CATEGORIES } from '../src/core/share'

const prefsOf = (p: (typeof PRESETS)[number], owned: Prefs['owned'] = {}): Prefs => ({ ...DEFAULT_PREFS, ...p.prefs, owned })
const ready = PRESETS.filter((p) => p.claim)

describe('configs prêtes', () => {
  test('les configs demandées sont là', () => {
    const labels = ready.map((p) => p.label)
    for (const l of ['PC Fortnite compétitif 240 FPS', 'PC CS2 compétitif', 'PC Valorant 240 FPS', 'PC gaming 1080p', 'PC gaming 1440p', 'PC gaming 4K', 'PC streaming', 'PC gaming priorité esthétique', 'PC haut de gamme']) expect(labels).toContain(l)
  })

  test.each(PRESETS.map((p) => [p.label, p] as const))('%s : config compatible, dans le budget', (_l, p) => {
    const prefs = prefsOf(p)
    const build = customise(prefs, {})
    expect(build.missing).toBe(0)
    expect(build.total).toBeLessThanOrEqual(prefs.budget)
    expect(issues(build.parts)).toEqual([])
    expect(unmet(build.parts, prefs)).toEqual([])
    const gear = composeGear(prefs, { categories: DEFAULT_CATEGORIES })
    expect(gear.total).toBeLessThanOrEqual(prefs.gearBudget)
    // Écran 240 Hz demandé : l'écran choisi l'a vraiment.
    if (prefs.screen.hz) {
      const screen = gear.lines.find((l) => l.category === 'ecran')
      expect(hzStep(screen!.item.shape.hz ?? 0)).toBe(prefs.screen.hz)
    }
  })

  test.each(ready.map((p) => [p.label, p] as const))('%s : le texte vient de fps.ts pour la config composée', (_l, p) => {
    const claim = p.claim!
    const parts = customise(prefsOf(p), {}).parts
    const text = claimText(claim, parts)
    const g = game(claim.game)
    expect(text.startsWith(g.name)).toBe(true)
    expect(text).toContain(claim.res === '4k' ? '4K' : claim.res)
    const e = estimate(g, parts, claim.res, claim.quality)
    if (g.noData) {
      expect(text).toContain('pas de mesure récente')
      expect(text).not.toMatch(/environ/)
      return
    }
    expect(e).toBeDefined()
    expect(text).toContain(`environ ${e!.low}-${e!.high} FPS, estimation`)
    // Le nom promet un objectif : la config composée le tient d'après l'estimation.
    if (claim.target) {
      expect(e!.fps).toBeGreaterThanOrEqual(claim.target)
      expect(text).not.toContain('pas atteint')
    }
  })

  test('avec une carte trop faible déjà à toi, le texte suit et dit que l’objectif n’est pas atteint', () => {
    const p = PRESETS.find((x) => x.id === 'qhd')!
    const strong = claimText(p.claim!, customise(prefsOf(p), {}).parts)
    const weak = claimText(p.claim!, customise(prefsOf(p, { gpu: 'gpu-1660s' }), {}).parts)
    expect(weak).not.toBe(strong)
    expect(weak).toMatch(/pas atteint|donnée indisponible/)
  })

  test('Valorant : aucune mesure récente, rien n’est chiffré', () => {
    const p = PRESETS.find((x) => x.id === 'valorant')!
    expect(claimText(p.claim!, customise(prefsOf(p), {}).parts)).toBe('Valorant, 1080p, réglages bas : pas de mesure récente, FPS non chiffrés ; objectif 240 FPS impossible à vérifier.')
  })

  test('aucun nombre d’images par seconde écrit à la main dans les presets', () => {
    const source = readFileSync('src/core/presets.ts', 'utf8')
    // Seuls les objectifs (target) et les libellés qui les reprennent ont le droit d'écrire « N FPS ».
    expect(source.match(/\d+\s*(FPS|images)/g) ?? []).toEqual(['240 FPS', '240 FPS'])
    for (const p of PRESETS) expect(p.hint).not.toMatch(/FPS|images/)
  })
})
