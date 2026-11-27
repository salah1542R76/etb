import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, test } from 'vitest'
import { createApi } from '../server/api'
import { createGuard } from '../server/guard'
import { SERVER_MESSAGES, langFrom } from '../server/messages'
import { assemblySteps, progressText } from '../src/core/assembly'
import { compose } from '../src/core/composer'
import { creditsText } from '../src/core/credits'
import { GAMES, game } from '../src/core/games'
import { LESSONS } from '../src/core/lessons'
import { DEFAULT_PREFS, type Prefs } from '../src/core/model'
import { euros } from '../src/core/money'
import { PRESETS, claimText } from '../src/core/presets'
import { STORE_INFO } from '../src/core/stores'
import { parseWishes } from '../src/core/wishes'
import { detectLang, lang, setLang, t } from '../src/i18n'
import { GAME_EN, PRESET_EN } from '../src/i18n/content-en'
import { en } from '../src/i18n/en'
import { fr } from '../src/i18n/fr'
import { EXAMPLES_EN, EXAMPLES_FR, useRemote } from '../src/state/remote'
import { useWallet } from '../src/state/wallet'
import { useWorkspace } from '../src/state/workspace'
import { Meter } from '../src/ui/controls'
import { Needs } from '../src/ui/needs'
import { CreditsPanel } from '../src/ui/wallet'

afterEach(() => setLang('fr'))

const placeholders = (v: unknown) => [...new Set(JSON.stringify(v).match(/\{\w+\}/g) ?? [])].sort()

describe('dictionnaires', () => {
  test('chaque clé française existe en anglais, et inversement, avec la même forme et les mêmes variables', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(fr).sort())
    for (const key of Object.keys(fr) as (keyof typeof fr)[]) {
      expect(typeof en[key], key).toBe(typeof fr[key])
      expect(placeholders(en[key]), key).toEqual(placeholders(fr[key]))
      expect(JSON.stringify(en[key]).length, key).toBeGreaterThan(2)
    }
  })

  test('les textes structurés anglais couvrent les jeux et les configs prêtes', () => {
    for (const id of Object.keys(GAME_EN)) expect(GAMES.some((g) => g.id === id), id).toBe(true)
    for (const g of GAMES) for (const field of ['load', 'caveat', 'noData'] as const) if (g[field]) expect(GAME_EN[g.id]?.[field], `${g.id}.${field}`).toBeTruthy()
    for (const p of PRESETS) expect(PRESET_EN[p.id], p.id).toBeDefined()
  })

  test('le serveur a les mêmes messages dans les deux langues', () => {
    expect(Object.keys(SERVER_MESSAGES.en).sort()).toEqual(Object.keys(SERVER_MESSAGES.fr).sort())
    for (const key of Object.keys(SERVER_MESSAGES.fr) as (keyof typeof SERVER_MESSAGES.fr)[]) expect(placeholders(SERVER_MESSAGES.en[key]), key).toEqual(placeholders(SERVER_MESSAGES.fr[key]))
  })
})

describe('langue', () => {
  test('par défaut : le choix gardé, sinon français pour toute variante de fr, anglais pour le reste', () => {
    expect(detectLang('en', 'fr-FR')).toBe('en')
    expect(detectLang('fr', 'en-US')).toBe('fr')
    expect(detectLang(null, 'fr-CA')).toBe('fr')
    expect(detectLang(null, 'FR')).toBe('fr')
    expect(detectLang(null, 'en-GB')).toBe('en')
    expect(detectLang(null, 'de-DE')).toBe('en')
    expect(detectLang('xx', undefined)).toBe('en')
    // Hors navigateur (tests, serveur) : français.
    expect(lang()).toBe('fr')
  })

  test('variables et pluriels selon la langue', () => {
    expect(t('credits.count', { n: 0, count: '0' })).toBe('0 crédit')
    expect(t('credits.count', { n: 1, count: '1' })).toBe('1 crédit')
    expect(t('credits.count', { n: 2, count: '2' })).toBe('2 crédits')
    setLang('en')
    expect(t('credits.count', { n: 0, count: '0' })).toBe('0 credits')
    expect(t('credits.count', { n: 1, count: '1' })).toBe('1 credit')
    expect(t('pc.title', { total: '€900' })).toBe('Your PC, about €900')
    expect(creditsText(1000)).toBe('1,000 credits')
  })

  test('les prix restent en euros, écrits à la façon de chaque langue', () => {
    expect(euros(1234)).toMatch(/^1\s234\s€$/u)
    setLang('en')
    expect(euros(1234)).toBe('€1,234')
    expect(t('money.more', { amount: euros(50) })).toBe('€50 more')
  })

  test('les leçons, les magasins et les jeux suivent la langue', () => {
    expect(LESSONS.gpu.title).toBe('Carte graphique')
    expect(STORE_INFO.leboncoin.kind).toBe('Occasion')
    setLang('en')
    expect(LESSONS.gpu.title).toBe('Graphics card')
    expect(STORE_INFO.leboncoin.kind).toBe('Used')
    expect(STORE_INFO.leboncoin.label).toBe('Leboncoin')
    expect(game('cs2').load).toMatch(/processor/)
    expect(PRESETS.find((p) => p.id === 'cs2')!.label).toBe('Competitive CS2 PC')
  })

  test('l’estimation d’une config prête est écrite dans la langue, avec les mêmes chiffres', () => {
    const preset = PRESETS.find((p) => p.id === 'valorant')!
    const parts = compose({ ...DEFAULT_PREFS, ...preset.prefs } as Prefs).parts
    expect(claimText(preset.claim!, parts)).toContain('pas de mesure récente, FPS non chiffrés ; objectif 240 FPS impossible à vérifier')
    setLang('en')
    expect(claimText(preset.claim!, parts)).toBe('Valorant, 1080p, low settings: no recent measurement, FPS not estimated; target of 240 FPS cannot be checked.')
  })
})

describe('affichage', () => {
  test('quelques écrans changent de langue', () => {
    useWorkspace.getState().restart()
    const before = renderToString(<Needs />)
    expect(before).toContain('Quel PC te faut-il ?')
    setLang('en')
    const after = renderToString(<Needs />)
    expect(after).toContain('Which PC do you need?')
    expect(after).toContain('Ready-made builds')
    expect(after).not.toContain('Quel PC te faut-il')
    expect(renderToString(<Meter total={800} budget={1000} missing={0} />)).toContain('€200 left out of €1,000')
  })

  // Rendu serveur : les magasins zustand y montrent leur état de départ, d'où un portefeuille vide.
  test('le panneau des crédits passe en anglais', () => {
    const before = renderToString(<CreditsPanel />)
    expect(before).toContain('Code de récupération')
    expect(before).toMatch(/1\s000 crédits/u)
    setLang('en')
    const html = renderToString(<CreditsPanel />)
    expect(html).toContain('Recovery code')
    expect(html).toContain('1,000 credits')
    expect(html).toContain('€2.99')
    expect(html).not.toMatch(/crédit|Retrouver/)
  })
})

describe('montage en anglais', () => {
  const builds: Partial<Prefs>[] = [{}, { budget: 600, usage: 'bureau' }, { budget: 2500, cooling: 'liquide' }, { budget: 1200, cpuBrand: 'intel' }, { budget: 3500, rgb: 'oui' }, { budget: 900, cpuBrand: 'amd', minRam: 32 }]
  test('mêmes étapes, même ordre, mêmes gestes que le français', () => {
    for (const wish of builds) {
      const parts = compose({ ...DEFAULT_PREFS, ...wish }).parts
      const french = assemblySteps(parts)
      setLang('en')
      const english = assemblySteps(parts)
      setLang('fr')
      expect(english.map((s) => [s.id, s.action, s.how.length, s.mistakes.length, s.safety.length, s.plugs?.length ?? 0, !!s.screws])).toEqual(
        french.map((s) => [s.id, s.action, s.how.length, s.mistakes.length, s.safety.length, s.plugs?.length ?? 0, !!s.screws]),
      )
      // Les noms des pièces viennent du catalogue, commun aux deux langues ; le reste ne garde aucun mot français.
      const names = Object.values(parts).map((p) => `${p.brand} ${p.name}`)
      const text = english.flatMap((s) => [s.title, s.where, ...s.how, ...s.mistakes, ...s.safety, ...(s.plugs ?? []), s.screws ?? '']).join(' ')
      expect(names.reduce((x, n) => x.replaceAll(n, ''), text)).not.toMatch(/\b(?:le|la|les|du|des|une?|pour|avec|carte|boîtier)\b/)
      // Le ventirad fourni n'a pas de vrai nom : « Fourni Refroidisseur vendu avec… » ne doit apparaître dans aucune langue.
      expect([text, ...french.map((s) => s.where)].join(' ')).not.toContain('Fourni ')
    }
    expect(builds.some((wish) => compose({ ...DEFAULT_PREFS, ...wish }).parts.cooler.type === 'fourni')).toBe(true)
  })

  test('la progression se dit dans la langue', () => {
    expect(progressText(2)).toBe('Étape 3 sur 12, 9 restantes')
    setLang('en')
    expect(progressText(2)).toBe('Step 3 of 12, 9 left')
    expect(progressText(11)).toBe('Step 12 of 12, last one')
  })
})

describe('demandes en anglais', () => {
  const read = (text: string) => parseWishes(text, { prefs: DEFAULT_PREFS })

  test('les tournures courantes donnent les mêmes réglages qu’en français', () => {
    expect(read('white MSI').prefs).toMatchObject({ color: 'blanc', brands: { all: ['MSI'] } })
    expect(read('1200 euros').prefs.budget).toBe(1200)
    expect(read('€1,500 for gaming').prefs).toMatchObject({ budget: 1500, usage: 'jeux' })
    expect(read('watercooling').prefs.cooling).toBe('liquide')
    expect(read('liquid cooling').prefs.cooling).toBe('liquide')
    expect(read('more RAM').prefs.minRam).toBe(32)
    expect(read('quiet, no RGB').prefs).toMatchObject({ quiet: true, rgb: 'non' })
    expect(read('no Nvidia').prefs.gpuBrand).toBe('amd')
    expect(read('used parts only').prefs).toBeDefined()
    for (const [english, french] of [
      ['white MSI, RTX 5070, 1200 euros', 'MSI blanc, RTX 5070, 1200 €'],
      ['between 800 and 1000 euros, no Nvidia', 'entre 800 et 1000 €, pas de Nvidia'],
      ['quiet Lian Li case', 'boîtier Lian Li silencieux'],
      ['wireless Logitech mouse under 60 euros', 'souris Logitech sans fil à moins de 60 €'],
    ]) {
      const a = read(english!)
      const b = read(french!)
      expect(a.prefs, english).toEqual(b.prefs)
      expect(a.caps, english).toEqual(b.caps)
    }
  })

  test('chaque exemple anglais proposé est compris en entier, et dit en anglais', async () => {
    expect(EXAMPLES_EN).toHaveLength(EXAMPLES_FR.length)
    setLang('en')
    useWallet.setState({ paywall: false, ready: true, unlocks: [], admin: false })
    for (const example of EXAMPLES_EN) {
      useRemote.setState({ ai: false, chat: false, busy: false, messages: [] })
      useWorkspace.getState().restart()
      await useRemote.getState().ask(example)
      const said = useRemote.getState().messages.at(-1)!
      expect(said.understood?.length, example).toBeGreaterThan(0)
      expect(said.missed?.filter((m) => !m.includes('Hz')), example).toEqual([])
      expect(said.text, example).toMatch(/^I understood: /)
    }
  })

  test('les étiquettes comprises sont dans la langue de l’interface', () => {
    expect(read('blanc, 32 Go').understood).toEqual(['blanc', 'mémoire : 32 Go'])
    setLang('en')
    expect(read('white, 32 GB').understood).toEqual(['white', 'memory: 32 GB'])
    expect(read('1200 euros').understood).toEqual(['PC budget: €1200'])
  })

  test('le français ne change pas : « j’ai » n’est pas une demande d’IA, Red Dead reste un jeu', () => {
    expect(read('j’ai déjà un écran').prefs.usage).toBeUndefined()
    expect(read('red dead redemption 2').game).toBe('rdr2')
  })
})

describe('erreurs du serveur', () => {
  const api = createApi({ client: undefined, guard: createGuard({ perIp: 50, windowMs: 60_000, daily: 500 }) })
  const ask = async (headers: Record<string, string>) => {
    const r = await api.request('/api/advisor', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ message: 'white', history: [], state: '' }) })
    return { status: r.status, error: ((await r.json()) as { error: string }).error }
  }

  test('x-lang décide, puis Accept-Language, sinon le français', async () => {
    expect(await ask({})).toEqual({ status: 503, error: SERVER_MESSAGES.fr.noKey })
    expect(await ask({ 'x-lang': 'en' })).toEqual({ status: 503, error: 'Claude is not connected on this site: the server key is missing.' })
    expect((await ask({ 'accept-language': 'en-US,en;q=0.9' })).error).toBe(SERVER_MESSAGES.en.noKey)
    expect((await ask({ 'accept-language': 'fr-CA,fr;q=0.9,en;q=0.5' })).error).toBe(SERVER_MESSAGES.fr.noKey)
    expect((await ask({ 'x-lang': 'fr', 'accept-language': 'en' })).error).toBe(SERVER_MESSAGES.fr.noKey)
    const missing = await api.request('/api/nulle-part', { headers: { 'x-lang': 'en' } })
    expect(((await missing.json()) as { error: string }).error).toBe('Unknown address.')
  })

  test('lecture des en-têtes', () => {
    const from = (h: Record<string, string>) => langFrom((name) => h[name])
    expect(from({})).toBe('fr')
    expect(from({ 'x-lang': 'EN' })).toBe('en')
    expect(from({ 'x-lang': 'de', 'accept-language': 'de-DE' })).toBe('en')
    expect(from({ 'accept-language': 'en;q=0.4, fr;q=0.8' })).toBe('fr')
    expect(from({ 'accept-language': '*' })).toBe('fr')
  })
})
