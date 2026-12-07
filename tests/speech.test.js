import { describe, it, expect, vi, beforeEach } from 'vitest'

// A fake browser voice that records what it was asked to say and how fast.
const spoken = []
beforeEach(() => {
  spoken.length = 0
  globalThis.window = {
    speechSynthesis: {
      getVoices: () => [{ lang: 'en-IN' }],
      cancel: () => {},
      speak: (u) => { spoken.push({ text: u.text, rate: u.rate }); setTimeout(() => { u.onstart?.(); u.onend?.() }, 0) },
    },
  }
  globalThis.SpeechSynthesisUtterance = function (t) { this.text = t }
  vi.resetModules()
})

describe('slow speech', () => {
  it('says one word at a time, at a lower rate, so it is clearly slower than normal', async () => {
    vi.useFakeTimers()
    const { speak } = await import('../src/lib/speech.js')
    const p = speak('How much is it', 'en', { slow: true })
    await vi.runAllTimersAsync()
    await p
    expect(spoken.map((s) => s.text)).toEqual(['How', 'much', 'is', 'it'])
    expect(spoken.every((s) => s.rate <= 0.6)).toBe(true)
    vi.useRealTimers()
  })
  it('normal speech is one utterance', async () => {
    const { speak } = await import('../src/lib/speech.js')
    await speak('How much is it', 'en', { rate: 0.9 })
    expect(spoken).toHaveLength(1)
    expect(spoken[0].rate).toBe(0.9)
  })
  it('stopSpeaking ends a slow sentence early', async () => {
    vi.useFakeTimers()
    const { speak, stopSpeaking } = await import('../src/lib/speech.js')
    const p = speak('one two three four five', 'en', { slow: true })
    await vi.advanceTimersByTimeAsync(600)
    stopSpeaking()
    await vi.runAllTimersAsync()
    await p
    expect(spoken.length).toBeLessThan(5)
    vi.useRealTimers()
  })
})
