import { describe, it, expect } from 'vitest'
import phrasebank from '../src/data/phrasebank.json'
import glossary from '../src/data/glossary.json'
import manglish from '../src/data/manglish.json'
import { extractNumbers, checkNumbers, normalizeDigits } from '../src/lib/numbers.js'
import { decideAction } from '../src/lib/confidence.js'
import { similarity, normalizeText } from '../src/lib/text.js'
import { findPhrase, findGreeting, normalizeManglish, applyGlossary, phrasesForTrade, TRADES } from '../src/lib/phrases.js'
import { translate, TranslateError, inScript, looksEnglish } from '../src/lib/translate.js'
import { classifyLevels } from '../src/lib/audioLevel.js'
import { PASS_SCORE, isLevelUnlocked, levelStats, scoreAttempt } from '../src/lib/learn.js'
import { DEMOS } from '../src/lib/demos.js'

describe('numbers', () => {
  it('reads digits in Malayalam, Devanagari and Tamil scripts', () => {
    expect(normalizeDigits('൪൦൦ ४०० ௪௦௦')).toBe('400 400 400')
  })
  it('extracts digits and English number words', () => {
    expect(extractNumbers('The price is 400 rupees')).toEqual([400])
    expect(extractNumbers('three hundred and fifty rupees')).toEqual([350])
    expect(extractNumbers('It takes ten minutes')).toEqual([10])
  })
  it('extracts common Malayalam number words', () => {
    expect(extractNumbers('നാനൂറ് രൂപ')).toEqual([400])
    expect(extractNumbers('നാനൂറ്റി അമ്പത് രൂപ')).toEqual([450])
  })
  it('matches when the numbers survive translation', () => {
    expect(checkNumbers('കിലോയ്ക്ക് 400 രൂപ', '400 rupees per kilo', 'en').status).toBe('match')
  })
  it('blocks a changed price', () => {
    const r = checkNumbers('കിലോയ്ക്ക് 400 രൂപ', '40 rupees per kilo', 'en')
    expect(r.status).toBe('mismatch')
  })
  it('blocks an invented large number', () => {
    expect(checkNumbers('ഈ മീൻ ഫ്രഷ് ആണ്', 'This fish is fresh, 500 rupees', 'en').status).toBe('mismatch')
  })
  it('ignores stray small words like "one"', () => {
    expect(checkNumbers('ഇത് നല്ലതാണ്', 'This one is good', 'en').status).toBe('none')
  })
  it('flags numbers that vanished in Hindi or Tamil as unverified, not wrong', () => {
    expect(checkNumbers('കിലോയ്ക്ക് 400 രൂപ', 'चार सौ रुपये प्रति किलो', 'hi').status).toBe('unverified')
  })
})

describe('confidence', () => {
  it('rejects empty and low confidence', () => {
    expect(decideAction('', 0.9).kind).toBe('empty')
    expect(decideAction('hello', 0.5).kind).toBe('empty')
  })
  it('asks to confirm between 0.6 and 0.75', () => {
    expect(decideAction('hello', 0.6).kind).toBe('confirm')
    expect(decideAction('hello', 0.74).kind).toBe('confirm')
  })
  it('accepts 0.75 and above, and treats unknown confidence as acceptable', () => {
    expect(decideAction('hello', 0.75).kind).toBe('ok')
    expect(decideAction('hello', 0).kind).toBe('ok')
    expect(decideAction('hello', undefined).kind).toBe('ok')
  })
})

describe('text similarity', () => {
  it('ignores punctuation and case', () => {
    expect(similarity('This fish is fresh!', 'this fish is fresh')).toBe(1)
  })
  it('ignores zero-width joiners in Malayalam', () => {
    expect(normalizeText('ന‍')).toBe('ന')
  })
  it('scores different sentences low', () => {
    expect(similarity('hello there', 'completely different words')).toBeLessThan(0.5)
  })
})

describe('phrase bank', () => {
  it('has 12 phrases per trade, all four languages filled', () => {
    for (const t of TRADES) {
      const list = phrasesForTrade(t)
      expect(list).toHaveLength(12)
      for (const p of list) for (const k of ['en', 'ml', 'pron', 'hi', 'ta']) expect(p[k], `${p.id}.${k}`).toBeTruthy()
    }
  })
  it('keeps the same numbers in every language of a phrase', () => {
    for (const p of phrasebank.filter((x) => x.trade !== 'common')) {
      const en = extractNumbers(p.en).join(',')
      expect(extractNumbers(p.ml).join(','), p.id).toBe(en)
    }
  })
  it('finds an exact phrase and returns the reviewed translation', () => {
    const hit = findPhrase('കിലോയ്ക്ക് 400 രൂപയാണ്', 'ml', 'en', 'fish')
    expect(hit.target).toBe('The price is 400 rupees per kilo.')
  })
  it('never answers 300 with the 400 phrase', () => {
    expect(findPhrase('കിലോയ്ക്ക് 300 രൂപയാണ്', 'ml', 'en', 'fish')).toBeNull()
  })
  it('does not match phrases from another trade', () => {
    expect(findPhrase('ഹെയർകട്ട് 200 രൂപയാണ്', 'ml', 'en', 'fish')).toBeNull()
  })
  it('every demo line resolves from the phrase bank in every language', () => {
    for (const trade of TRADES) {
      for (const step of DEMOS[trade]) {
        const from = step.side === 'worker' ? 'ml' : 'en'
        const to = step.side === 'worker' ? ['en', 'hi', 'ta'] : ['ml']
        for (const t of to) expect(findPhrase(step.text, from, t, trade), `${trade}: ${step.text} -> ${t}`).not.toBeNull()
      }
    }
  })
})

describe('Manglish and glossary', () => {
  it('turns Malayalam-script English into English', () => {
    expect(normalizeManglish('ഈ മീൻ ഫ്രഷ് ആണ്, റേറ്റ് കുറവാണ്')).toBe('ഈ മീൻ fresh ആണ്, rate കുറവാണ്')
  })
  it('prefers the longer match', () => {
    expect(normalizeManglish('റൂം നമ്പർ 12')).toBe('room number 12')
  })
  it('does not replace inside a longer word', () => {
    expect(normalizeManglish('ഫ്രഷായിട്ടുള്ള')).toBe('ഫ്രഷായിട്ടുള്ള')
  })
  it('swaps fish names for the right English term', () => {
    expect(applyGlossary('കരിമീൻ ഉണ്ട്', 'ml', 'en', 'fish')).toContain('pearl spot')
  })
  it('swaps English fish names back to Malayalam for the worker', () => {
    expect(applyGlossary('Do you have prawns?', 'en', 'ml', 'fish')).toContain('ചെമ്മീൻ')
  })
  it('has at least 10 glossary terms per trade and valid Manglish entries', () => {
    for (const t of TRADES) expect(glossary.filter((g) => g.trade === t).length).toBeGreaterThanOrEqual(10)
    expect(Object.keys(manglish).length).toBeGreaterThan(20)
  })
})

describe('translate', () => {
  it('uses the phrase bank without touching the network', async () => {
    const fetchImpl = () => { throw new Error('should not be called') }
    const r = await translate('ഈ മീൻ ഫ്രഷ് ആണ്.', 'ml', 'hi', { trade: 'fish', fetchImpl })
    expect(r.via).toBe('phrasebank')
    expect(r.text).toBe('यह मछली ताज़ी है।')
  })
  it('falls back to the model and cleans Manglish and fish names first', async () => {
    let asked = ''
    const fetchImpl = async (url) => {
      asked = decodeURIComponent(url)
      return { ok: true, status: 200, json: async () => ({ responseStatus: 200, responseData: { translatedText: 'We have fresh pearl spot' } }) }
    }
    const r = await translate('കരിമീൻ ഫ്രഷ് ഉണ്ട്', 'ml', 'en', { trade: 'fish', fetchImpl })
    expect(r.via).toBe('model')
    expect(asked).toContain('pearl spot')
    expect(asked).toContain('fresh')
  })
  it('reports quota and network problems with clear codes', async () => {
    const quota = async () => ({ ok: true, status: 200, json: async () => ({ responseStatus: 200, responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL' } }) })
    await expect(translate('എന്തോ ഒന്ന്', 'ml', 'en', { trade: 'fish', fetchImpl: quota })).rejects.toMatchObject({ code: 'quota' })
    const down = async () => { throw new TypeError('Failed to fetch') }
    await expect(translate('എന്തോ ഒന്ന്', 'ml', 'en', { trade: 'fish', fetchImpl: down })).rejects.toBeInstanceOf(TranslateError)
  })
})

describe('audio level', () => {
  it('flags quiet, noisy and fine recordings', () => {
    expect(classifyLevels({ floor: 0.001, peak: 0.01 })).toBe('quiet')
    expect(classifyLevels({ floor: 0.12, peak: 0.3 })).toBe('noisy')
    expect(classifyLevels({ floor: 0.01, peak: 0.2 })).toBe('ok')
  })
})

describe('learning', () => {
  it('scores the best alternative', () => {
    const s = scoreAttempt('This fish is fresh.', [{ transcript: 'this fish is rush' }, { transcript: 'this fish is fresh' }])
    expect(s).toBe(1)
  })
  it('unlocks level 2 after 80% (rounded down) of level 1', () => {
    const progress = { 'fish-1': { passed: true }, 'fish-2': { passed: true } }
    expect(isLevelUnlocked('fish', 2, progress)).toBe(false)
    progress['fish-3'] = { passed: true }
    expect(isLevelUnlocked('fish', 2, progress)).toBe(true)
    expect(levelStats('fish', 1, progress)).toEqual({ total: 4, passed: 3 })
    expect(isLevelUnlocked('fish', 3, progress)).toBe(false)
  })
})

describe('learn scoring is strict word by word', () => {
  const pass = (t, h) => scoreAttempt(t, [{ transcript: h }]) >= PASS_SCORE
  it('accepts the right words regardless of case and punctuation', () => {
    expect(pass('Hello, welcome.', 'hello welcome')).toBe(true)
    expect(pass('What would you like?', 'What would you like')).toBe(true)
  })
  it('rejects a wrong word, even one that sounds close', () => {
    expect(pass('What would you like?', 'what food u like')).toBe(false)
    expect(pass('This fish is fresh.', 'this fish is old')).toBe(false)
    expect(pass('The fish was caught this morning.', 'the fish was caught this evening')).toBe(false)
  })
  it('treats spelled-out numbers and digits the same', () => {
    expect(pass('The price is 400 rupees per kilo.', 'the price is four hundred rupees per kilo')).toBe(true)
    expect(pass('Last price, 350 rupees.', 'last price three hundred and fifty rupees')).toBe(true)
    expect(pass('It will take 10 minutes.', 'it will take twenty minutes')).toBe(false)
    expect(pass("We need a copy of the student's certificate.", 'we need a copy of the students certificate')).toBe(true)
  })
  it('rejects extra words', () => {
    expect(pass('Hello, welcome.', 'hello welcome to my shop today')).toBe(false)
  })
})

import { moderate, maskFlagged } from '../src/lib/moderation.js'
import { translate } from '../src/lib/translate.js'

describe('safety filter', () => {
  it('lets ordinary shop talk through, including words that contain filtered letters', () => {
    for (const t of ['The price is 400 rupees per kilo.', 'Please contact the assistant at the class', 'Scunthorpe Essex Sussex', 'How much for the sardine?', 'ഈ മീൻ ഫ്രഷ് ആണ്.', 'यह मछली ताज़ा है।', 'இந்த மீன் புதியது.']) {
      expect(moderate(t).ok, t).toBe(true)
    }
  })
  it('blocks abuse in English, even disguised', () => {
    for (const t of ['you bitch', 'F U C K off', 'fuuuuck you', 'sh1t price', 'what a b!tch', 'You are an ASSHOLE.']) expect(moderate(t).ok, t).toBe(false)
  })
  it('blocks abuse in Malayalam, Hindi and Tamil (romanised and native script)', () => {
    for (const t of ['nee oru thendi aanu', 'തെണ്ടി പോടാ', 'madarchod', 'अरे चूतिया', 'ஒத்தா போ', 'thevidiya']) expect(moderate(t).ok, t).toBe(false)
  })
  it('blocks threats and sexual requests', () => {
    expect(moderate('I will kill you').category).toBe('threat')
    expect(moderate('send nudes please').category).toBe('sexual')
  })
  it('masks what it shows', () => {
    const r = moderate('you bitch')
    expect(maskFlagged('you bitch', r.flagged)).toBe('you b****')
  })
})

describe('translation goes through English for Malayalam <-> Hindi/Tamil', () => {
  // Realistic service: answers in the right script for the requested target language.
  const SAY = { en: 'How much is this', hi: 'यह कितने का है', ta: 'இது எவ்வளவு', ml: 'ഇത് എത്ര രൂപ' }
  const mock = (log) => async (url) => {
    const q = new URL(url).searchParams
    log.push(q.get('langpair'))
    const [, b] = q.get('langpair').split('|')
    return { ok: true, status: 200, json: async () => ({ responseStatus: 200, responseData: { translatedText: SAY[b] } }) }
  }
  it('uses two hops for ml -> hi', async () => {
    const log = []
    const r = await translate('എത്ര രൂപ ഉണ്ട് ഇതിന്', 'ml', 'hi', { trade: 'fish', fetchImpl: mock(log) })
    expect(log).toEqual(['ml|en', 'en|hi'])
    expect(r.pivot).toBe(SAY.en)
    expect(r.text).toBe(SAY.hi)
  })
  it('uses two hops for ta -> ml, one hop for ml -> en', async () => {
    const a = []
    await translate('இந்த கடையில் இன்று புதிய இறால் கிடைக்குமா', 'ta', 'ml', { trade: 'fish', fetchImpl: mock(a) })
    expect(a).toEqual(['ta|en', 'en|ml'])
    const b = []
    await translate('എത്ര രൂപ ഉണ്ട് ഇതിന്', 'ml', 'en', { trade: 'fish', fetchImpl: mock(b) })
    expect(b).toEqual(['ml|en'])
  })
})

describe('translation safety net', () => {
  const reply = (text) => async () => ({ ok: true, status: 200, json: async () => ({ responseStatus: 200, responseData: { translatedText: text } }) })
  it('detects script and real English', () => {
    expect(inScript('यह मछली ताज़ी है', 'hi')).toBe(true)
    expect(inScript('ciao mondo', 'hi')).toBe(false)
    expect(inScript('இது எவ்வளவு', 'ta')).toBe(true)
    expect(looksEnglish('How much is this fish')).toBe(true)
    expect(looksEnglish('ciao mondo')).toBe(false)
  })
  it('refuses Malayalam typed in English letters instead of guessing', async () => {
    const fetchImpl = async () => { throw new Error('must not call the service') }
    await expect(translate('vilakkanam enikku', 'ml', 'hi', { trade: 'fish', fetchImpl })).rejects.toMatchObject({ code: 'unreliable' })
  })
  it('refuses an English hop that comes back as another language', async () => {
    await expect(translate('എന്തോ ഒന്ന്', 'ml', 'hi', { trade: 'fish', fetchImpl: reply('ciao mondo') })).rejects.toMatchObject({ code: 'unreliable' })
  })
  it('refuses a Hindi or Tamil result that is not in that script', async () => {
    await expect(translate('How are you today my friend', 'en', 'hi', { trade: 'fish', fetchImpl: reply('Bonjour le monde') })).rejects.toMatchObject({ code: 'unreliable' })
    await expect(translate('How are you today my friend', 'en', 'ta', { trade: 'fish', fetchImpl: reply('hola amigo') })).rejects.toMatchObject({ code: 'unreliable' })
  })
  it('refuses a long unrelated sentence for a one-word input', async () => {
    const long = 'இது ஒரு மிக நீண்ட தொடர்பில்லாத வாக்கியம் என்று ஒரு சேவை தவறாக திருப்பி அனுப்புகிறது இங்கே'
    await expect(translate('Receipt', 'en', 'ta', { trade: 'fish', fetchImpl: reply(long) })).rejects.toMatchObject({ code: 'unreliable' })
  })
  it('still accepts a good result', async () => {
    const r = await translate('How are you today my friend', 'en', 'hi', { trade: 'fish', fetchImpl: reply('आज आप कैसे हैं मेरे दोस्त') })
    expect(r.text).toBe('आज आप कैसे हैं मेरे दोस्त')
  })
})

describe('greetings table', () => {
  it('translates "namaskaram" typed in English letters, with no network', async () => {
    const fetchImpl = async () => { throw new Error('must not call the service') }
    expect((await translate('namaskaram', 'ml', 'hi', { trade: 'fish', fetchImpl })).text).toBe('नमस्ते')
    expect((await translate('Namaskaram!', 'ml', 'ta', { trade: 'fish', fetchImpl })).text).toBe('வணக்கம்')
    expect((await translate('നമസ്കാരം', 'ml', 'hi', { trade: 'fish', fetchImpl })).text).toBe('नमस्ते')
  })
  it('works from the customer side and into English and Malayalam', () => {
    expect(findGreeting('वणक्कम', 'ta', 'en')).toBeNull()
    expect(findGreeting('வணக்கம்', 'ta', 'ml').target).toBe('നമസ്കാരം')
    expect(findGreeting('thank you', 'en', 'ml').target).toBe('നന്ദി')
    expect(findGreeting('नमस्ते', 'hi', 'en').target).toBe('Hello')
  })
  it('only matches the whole utterance', () => {
    expect(findGreeting('namaskaram how much is the fish', 'ml', 'hi')).toBeNull()
  })
})
