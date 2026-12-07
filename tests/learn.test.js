import { describe, it, expect } from 'vitest'
import { wordDiff, scoreAttempt, PASS_SCORE } from '../src/lib/learn.js'

describe('Learn scoring and feedback', () => {
  it('names the words that were missed and the ones that do not belong', () => {
    const d = wordDiff('what food u like', 'What would you like?')
    expect(d.missing).toEqual(['would', 'you'])
    expect(d.extra).toEqual(['food', 'u'])
  })
  it('a perfect repeat has no diff and passes', () => {
    expect(wordDiff('how much is it', 'How much is it?')).toEqual({ missing: [], extra: [] })
    expect(scoreAttempt('How much is it?', [{ transcript: 'how much is it' }])).toBeGreaterThanOrEqual(PASS_SCORE)
  })
  it('a wrong sentence stays below the pass mark', () => {
    expect(scoreAttempt('What would you like?', [{ transcript: 'what food u like' }])).toBeLessThan(PASS_SCORE)
  })
  it('silence has everything missing', () => {
    expect(wordDiff('', 'Good morning')).toEqual({ missing: ['good', 'morning'], extra: [] })
  })
})
