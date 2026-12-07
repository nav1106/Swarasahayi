import { describe, it, expect, beforeEach } from 'vitest'
import { checkHealth, aiOn, resetAi, setAiFetch, aiModerate, aiTutor, markDown } from '../src/lib/aiServer.js'
import { translate } from '../src/lib/translate.js'

const HEALTH = { ok: true, fake: true, services: { asr: { enabled: true }, mt: { enabled: true }, tts: { enabled: false }, rag: { enabled: true }, llm: { enabled: true } } }
const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, blob: async () => new Blob([]) })

beforeEach(() => { resetAi(); setAiFetch(null) })

describe('optional AI server', () => {
  it('is off by default and the app translates without it', async () => {
    expect(aiOn('mt')).toBe(false)
    const r = await translate('How much is it?', 'en', 'ml', { trade: 'fish', fetchImpl: async () => reply({ responseData: { translatedText: 'ഇതിന് എത്ര?' } }) })
    expect(r.via).toBe('model')
  })

  it('turns services on from /health and respects per-service enabled flags', async () => {
    setAiFetch(async () => reply(HEALTH))
    await checkHealth()
    expect(aiOn('mt')).toBe(true)
    expect(aiOn('tts')).toBe(false)
  })

  it('ignores a host that answers /ai/health with a web page', async () => {
    setAiFetch(async () => ({ ok: true, status: 200, json: async () => { throw new Error('not json') } }))
    await checkHealth()
    expect(aiOn('mt')).toBe(false)
  })

  it('sends translations to the server and keeps the phrase bank first', async () => {
    const calls = []
    setAiFetch(async (url, init) => {
      calls.push(url)
      if (url.endsWith('/health')) return reply(HEALTH)
      return reply({ text: 'हिंदी', engine: 'IndicTrans2', reviewed: false, grounding: [] })
    })
    await checkHealth()
    const viaServer = await translate('ഇന്ന് മഴയാണ്, നാളെ വരൂ', 'ml', 'hi', { trade: 'fish', fetchImpl: async () => { throw new Error('should not be called') } })
    expect(viaServer).toMatchObject({ text: 'हिंदी', via: 'model', engine: 'IndicTrans2', verified: false })
    expect(calls.filter((u) => u.endsWith('/translate'))).toHaveLength(1)
    const bank = await translate('Hello, welcome.', 'en', 'ml', { trade: 'fish' })
    expect(bank.via).toBe('phrasebank')
    expect(calls.filter((u) => u.endsWith('/translate'))).toHaveLength(1)
  })

  it('marks a reviewed phrase from RAG as verified', async () => {
    setAiFetch(async (url) => (url.endsWith('/health') ? reply(HEALTH) : reply({ text: 'ശരി', engine: 'reviewed-phrase', reviewed: true })))
    await checkHealth()
    const r = await translate('some new wording', 'en', 'ml', {})
    expect(r.verified).toBe(true)
  })

  it('falls back to the browser service when the AI server fails, and stops retrying it for a while', async () => {
    let serverCalls = 0
    setAiFetch(async (url) => { if (url.endsWith('/health')) return reply(HEALTH); serverCalls++; return reply({}, 503) })
    await checkHealth()
    const fetchImpl = async () => reply({ responseData: { translatedText: 'ഫാൾബാക്ക് ഉത്തരം' } })
    const r = await translate('Do you have change?', 'en', 'ml', { fetchImpl })
    expect(r.text).toBe('ഫാൾബാക്ക് ഉത്തരം')
    expect(aiOn('mt')).toBe(false)
    await translate('Do you have change?', 'en', 'ml', { fetchImpl })
    expect(serverCalls).toBe(1)
  })

  it('moderation second opinion fails open when the server is down or slow', async () => {
    expect(await aiModerate('anything', 'en')).toBeNull()
    setAiFetch(async (url) => { if (url.endsWith('/health')) return reply(HEALTH); throw new Error('timeout') })
    await checkHealth()
    expect(await aiModerate('anything', 'en')).toBeNull()
  })

  it('returns a moderation verdict and a tutor hint when the LLM is up', async () => {
    setAiFetch(async (url) => {
      if (url.endsWith('/health')) return reply(HEALTH)
      if (url.endsWith('/moderate')) return reply({ flag: true, category: 'abuse' })
      return reply({ hint: 'Say "would" and "you".', engine: 'rules' })
    })
    await checkHealth()
    expect((await aiModerate('x', 'en')).flag).toBe(true)
    expect(await aiTutor('What would you like?', 'what food u like')).toMatch(/would/)
  })

  it('can be marked down by hand', async () => {
    setAiFetch(async () => reply(HEALTH))
    await checkHealth()
    markDown('mt')
    expect(aiOn('mt')).toBe(false)
  })
})
