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
const json = (cpu: string, gpu: string) => JSON.stringify({ cpu, gpu })

describe('l’IA choisit', () => {
  test.each([800, 1000, 1300, 1600, 2000, 2500, 3500])('à %i €, tout choix accepté tient le budget et se monte', (budget) => {
    const p = prefs({ budget })
    const offer = offerFor(p)
    if (!offer) return
    let accepted = 0
    for (const c of offer.cpus)
      for (const g of offer.gpus) {
        const v = judge(p, offer, c.part.id, g.part.id)
        if (!v.ok) continue
        accepted++
        expect(v.build.total, `${c.part.id} ${g.part.id}`).toBeLessThanOrEqual(budget)
        expect(issues(v.build.parts)).toEqual([])
        expect([v.build.parts.cpu.id, v.build.parts.gpu.id]).toEqual([c.part.id, g.part.id])
      }
    // La pièce du site fait toujours partie des choix qui passent.
    expect(accepted).toBeGreaterThan(0)
    expect(judge(p, offer, offer.base.parts.cpu.id, offer.base.parts.gpu.id).ok).toBe(true)
  }, 20_000)

  test('les marques demandées limitent les listes', () => {
    const offer = offerFor(prefs({ budget: 1600, cpuBrand: 'intel', gpuBrand: 'nvidia' }))
    for (const c of offer?.cpus ?? []) expect(c.part.vendor).toBe('intel')
    for (const g of offer?.gpus ?? []) expect(g.part.vendor).toBe('nvidia')
  })

  test('bureautique ou budget trop court : l’IA n’est pas appelée', async () => {
    const fake = ai()
    expect(await pick(fake, prefs({ usage: 'bureau' }))).toEqual({ status: 'sans-choix' })
    expect(await pick(fake, prefs({ budget: 300 }))).toEqual({ status: 'sans-choix' })
    expect(fake.asked).toHaveLength(0)
  })

  test('une pièce inventée est refusée, puis le second essai passe', async () => {
    const p = prefs({ budget: 1600 })
    const offer = offerFor(p)!
    const good = json(offer.base.parts.cpu.id, offer.base.parts.gpu.id)
    const fake = ai(json('cpu-invente', 'gpu-invente'), 'Voici : ' + good + ' Bonne partie.')
    expect(await pick(fake, p)).toMatchObject({ status: 'choisi', gpu: offer.base.parts.gpu.id })
    expect(fake.asked).toHaveLength(2)
  })

  test('deux réponses inutilisables : le site garde sa config', async () => {
    expect(await pick(ai('bonjour', '{"cpu":1}'), prefs({ budget: 1600 }))).toEqual({ status: 'refuse', reason: 'illisible' })
    expect(readPick('')).toBeUndefined()
  })

  test('la question ne donne que des pièces du catalogue et le maximum à ne pas dépasser', () => {
    const p = prefs({ budget: 1000 })
    const offer = offerFor(p)!
    const text = question(p, offer)
    expect(text).toContain(offer.allowance + ' €')
    expect(text.split(String.fromCharCode(10)).filter((l) => l.includes(' | ')).length).toBe(offer.cpus.length + offer.gpus.length)
  })

  test('sans pièce imposée, la composition ne change pas', () => {
    const p = prefs({ budget: 1600 })
    expect(customise(p, {}).total).toBe(compose(p).total)
  })
})
