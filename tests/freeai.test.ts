import { describe, expect, test } from 'vitest'
import { createApi } from '../server/api'
import { chat, readAnswer, type AiBinding } from '../server/freeai'
import { createGuard } from '../server/guard'

const answering = (content: string): AiBinding => ({ run: async () => ({ choices: [{ message: { content } }] }) })
const ask = (ai: AiBinding | undefined, body: unknown, perIp = 50) => {
  const app = createApi({ client: undefined, ai, guard: createGuard({ perIp, windowMs: 60_000, daily: 500 }) })
  return { app, send: () => app.request('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) }
}

describe('chat gratuit', () => {
  test('lit le JSON même entouré de texte', () => {
    expect(readAnswer('```json\n{"reply":"Ok.","command":"MSI, blanc"}\n```')).toEqual({ reply: 'Ok.', command: 'MSI, blanc' })
    expect(readAnswer('{"reply":"Bonne question."}')).toEqual({ reply: 'Bonne question.', command: '' })
  })

  test.each(['', 'bonjour', '{"command":"blanc"}'])('refuse une réponse illisible (%s)', (text) => {
    expect(() => readAnswer(text)).toThrow()
  })

  test('accepte aussi l’ancien format de réponse de Workers AI', async () => {
    const ai: AiBinding = { run: async () => ({ response: '{"reply":"Ok.","command":"blanc"}' }) }
    expect(await chat(ai, { message: 'blanc', history: [] })).toEqual({ reply: 'Ok.', command: 'blanc' })
  })

  test('/api/chat répond, et /api/status l’annonce', async () => {
    const { app, send } = ask(answering('{"reply":"Je mets du blanc.","command":"blanc"}'), { message: 'en blanc', history: [] })
    expect(await (await app.request('/api/status')).json()).toEqual({ ai: false, chat: true, payments: false })
    expect(await (await send()).json()).toEqual({ reply: 'Je mets du blanc.', command: 'blanc' })
  })

  test('sans IA : 503 ; quota épuisé ou panne : 502 sans détail', async () => {
    expect((await ask(undefined, { message: 'blanc', history: [] }).send()).status).toBe(503)
    const down = await ask({ run: async () => Promise.reject(new Error('3036 secret')) }, { message: 'blanc', history: [] }).send()
    expect(down.status).toBe(502)
    expect(await down.text()).not.toContain('secret')
  })

  test('message vide refusé et plafond appliqué', async () => {
    expect((await ask(answering('{}'), { message: '', history: [] }).send()).status).toBe(400)
    const { send } = ask(answering('{"reply":"Ok.","command":""}'), { message: 'blanc', history: [] }, 1)
    expect((await send()).status).toBe(200)
    expect((await send()).status).toBe(429)
  })
})
