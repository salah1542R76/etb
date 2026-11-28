import { describe, expect, test } from 'vitest'
import { pick, question, readPick } from '../server/aipick'
import { judge, offerFor } from '../src/core/aipick'
import { issues } from '../src/core/compat'
import { compose, customise } from '../src/core/composer'
import { DEFAULT_PREFS, STORES, type Prefs } from '../src/core/model'

const prefs = (p: Partial<Prefs>): Prefs => ({ ...DEFAULT_PREFS, stores: [...STORES], ...p })
/** Une fausse IA qui répond dans l'ordre donné. */
const ai = (...answers: string[]) => {
  const asked: unknown[] = []
  return { asked, run: async (_: string, input: Record<string, unknown>) => (asked.push(input), { response: answers.shift() ?? '' }) }
}

const CASES: Partial<Prefs>[] = [
  { budget: 800 },
  { budget: 1000 },
  { budget: 1200, usage: 'esport', resolution: '1080p' },
  { budget: 1600 },
  { budget: 2000, usage: 'creation' },
  { budget: 2500, resolution: '4k' },
  { budget: 3500 },
]

describe('l’IA choisit', () => {
  test.each(CASES)(
    'tout PC proposé tient le budget, se monte et reste le même une fois appliqué : %o',
    (wanted) => {
      const p = prefs(wanted)
      const offer = offerFor(p)
      if (!offer) return
      expect(offer.pairs.length).toBeGreaterThan(1)
      expect(offer.pairs.length).toBeLessThanOrEqual(8)
      expect(offer.pairs.some((x) => x.cpu.id === offer.base.parts.cpu.id && x.gpu.id === offer.base.parts.gpu.id)).toBe(true)
      for (const pair of offer.pairs) {
        expect(judge(p, pair.cpu.id, pair.gpu.id).ok, `${pair.cpu.id} ${pair.gpu.id}`).toBe(true)
        const applied = customise(p, { cpu: pair.cpu.id, gpu: pair.gpu.id })
        expect(applied.total).toBe(pair.build.total)
        expect(applied.total).toBeLessThanOrEqual(p.budget)
        expect(issues(applied.parts)).toEqual([])
      }
    },
    30_000,
  )

  test('à 1000 € et à 1600 €, l’IA a un vrai choix', () => {
    for (const budget of [1000, 1600]) expect(offerFor(prefs({ budget }))?.pairs.length ?? 0, String(budget)).toBeGreaterThan(1)
  }, 30_000)

  test('les marques demandées sont respectées', () => {
    for (const pair of offerFor(prefs({ budget: 1600, cpuBrand: 'intel', gpuBrand: 'nvidia' }))?.pairs ?? []) {
      expect(pair.cpu.vendor).toBe('intel')
      expect(pair.gpu.vendor).toBe('nvidia')
    }
  }, 30_000)

  test('bureautique ou budget trop court : l’IA n’est pas appelée', async () => {
    const fake = ai()
    expect(await pick(fake, prefs({ usage: 'bureau' }))).toEqual({ status: 'sans-choix' })
    expect(await pick(fake, prefs({ budget: 300 }))).toEqual({ status: 'sans-choix' })
    expect(fake.asked).toHaveLength(0)
  })

  test('un numéro hors liste est refusé, puis le second essai passe', async () => {
    const p = prefs({ budget: 1600 })
    const offer = offerFor(p)!
    const fake = ai('{"choix":99}', 'Voici : {"choix":1} Bonne partie.')
    expect(await pick(fake, p)).toEqual({ status: 'choisi', cpu: offer.pairs[0]!.cpu.id, gpu: offer.pairs[0]!.gpu.id })
    expect(fake.asked).toHaveLength(2)
  }, 30_000)

  test('deux réponses inutilisables : le site garde sa config', async () => {
    expect(await pick(ai('bonjour', '{"choix":"deux"}'), prefs({ budget: 1600 }))).toEqual({ status: 'refuse' })
    expect(readPick('', 5)).toBeUndefined()
    expect(readPick('{"choix":0}', 5)).toBeUndefined()
  }, 30_000)

  test('la question numérote chaque PC proposé', () => {
    const p = prefs({ budget: 1000 })
    const offer = offerFor(p)!
    expect(question(p, offer).split('\n')).toHaveLength(offer.pairs.length + 1)
  }, 30_000)

  test('sans pièce imposée, la composition ne change pas', () => {
    const p = prefs({ budget: 1600 })
    expect(customise(p, {}).total).toBe(compose(p).total)
  })
})
