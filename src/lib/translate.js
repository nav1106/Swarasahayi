import { findPhrase, findGreeting, normalizeManglish, applyGlossary } from './phrases.js'
import { aiOn, aiTranslate } from './aiServer.js'
import phrasebank from '../data/phrasebank.json'
import glossary from '../data/glossary.json'

export class TranslateError extends Error {
  constructor(code, message) {
    super(message || code)
    this.code = code // network | quota | empty | config | unreliable
  }
}

const API_URL = import.meta.env?.VITE_TRANSLATE_API_URL || ''
const API_KEY = import.meta.env?.VITE_TRANSLATE_API_KEY || ''


// ---- Safety net for free translation services ----
// MyMemory (and similar) can return a match from another language, or a long unrelated sentence, for words it
// does not know (for example an Italian greeting for a Malayalam word typed in English letters). Nothing is shown
// or spoken unless it is in the right script, looks like real English where English is expected, and is a
// believable length.
const RANGE = { ml: /[ഀ-ൿ]/g, hi: /[ऀ-ॿ]/g, ta: /[஀-௿]/g, en: /[A-Za-z]/g }
const MIN_SHARE = { en: 0.9, ml: 0.5, hi: 0.6, ta: 0.6 }

export function scriptShare(text, lang) {
  const letters = String(text).match(/\p{L}/gu) || []
  if (!letters.length) return 0
  return (String(text).match(RANGE[lang]) || []).length / letters.length
}
export const inScript = (text, lang) => scriptShare(text, lang) >= (MIN_SHARE[lang] ?? 0.5)

const STOPWORDS = `a an the and or but if so to of in on at for from with by as is are was were be been am do does did have has had
i you he she it we they me my your our their this that these those there here what which who whom when where why how
not no yes ok okay please sorry thanks thank hello hi welcome good morning evening night sir madam bye sure can could
will would shall should may might must need want like get give take come go see know tell say ask wait stop let
one two three four five six seven eight nine ten hundred thousand rupees rupee price much many more less some any all
today tomorrow now later again right left straight near far fresh time minute minutes kilo kg piece pieces cut hair
very too also just only about up down out off over under before after then than too money cash change card pay paid
bill number name phone address room ticket form office meeting appointment doctor`.split(/\s+/)
const ENGLISH = new Set(STOPWORDS)
for (const e of [...phrasebank.map((p) => p.en), ...glossary.map((g) => g.en)]) {
  for (const w of String(e).toLowerCase().replace(/[^a-z\s']/g, ' ').split(/\s+/)) if (w) ENGLISH.add(w.replace(/'/g, ''))
}

export function looksEnglish(text) {
  const words = String(text).toLowerCase().replace(/[^a-z\s']/g, ' ').split(/\s+/).filter(Boolean).map((w) => w.replace(/'/g, ''))
  if (!words.length) return false
  const known = words.filter((w) => ENGLISH.has(w)).length
  return words.length <= 3 ? known >= 1 : known / words.length >= 0.34
}

const wordCount = (t) => (String(t).match(/\S+/g) || []).length

// Throws unless `out` is a believable translation of `src` into `lang`.
function assertReliable(src, out, lang) {
  const ok = inScript(out, lang)
    && (lang !== 'en' || looksEnglish(out))
    && wordCount(out) <= wordCount(src) * 4 + 6
  if (!ok) throw new TranslateError('unreliable', `unreliable ${lang} output`)
}

// Adapter 1: any LibreTranslate-compatible server (self-hosted IndicTrans2 can sit behind one).
async function libreTranslate(text, from, to, fetchImpl) {
  const res = await fetchImpl(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: text, source: from, target: to, format: 'text', ...(API_KEY ? { api_key: API_KEY } : {}) }),
  })
  if (res.status === 429) throw new TranslateError('quota')
  if (!res.ok) throw new TranslateError('network', `HTTP ${res.status}`)
  const data = await res.json()
  if (!data.translatedText) throw new TranslateError('empty')
  return data.translatedText
}

// Adapter 2 (default, needs no key): MyMemory's free public endpoint. Rate limited.
async function myMemory(text, from, to, fetchImpl) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 450))}&langpair=${from}|${to}`
  const res = await fetchImpl(url)
  if (!res.ok) throw new TranslateError('network', `HTTP ${res.status}`)
  const data = await res.json()
  const out = data?.responseData?.translatedText
  if (data?.responseStatus === 429 || /MYMEMORY WARNING/i.test(out || '')) throw new TranslateError('quota')
  if (!out) throw new TranslateError('empty')
  return out
}

// Order: reviewed phrase bank (offline, exact) -> trade glossary + Manglish clean-up -> remote model.
export async function translate(text, from, to, { trade, fetchImpl } = {}) {
  const f = fetchImpl || (typeof fetch !== 'undefined' ? fetch.bind(globalThis) : null)
  if (from === to) return { text, via: 'same', verified: false }

  const phrase = findPhrase(text, from, to, trade)
  if (phrase) return { text: phrase.target, via: 'phrasebank', verified: true }
  const greeting = findGreeting(text, from, to)
  if (greeting) return { text: greeting.target, via: 'phrasebank', verified: true }

  // Open models (IndicTrans2 + RAG over the phrase bank), when the optional AI server is running.
  // One direct hop for every pair, including Malayalam <-> Hindi/Tamil, so no English pivot is needed.
  if (aiOn('mt')) {
    try {
      const r = await aiTranslate(from === 'ml' ? normalizeManglish(text) : text, from, to, trade)
      if (r.text && inScript(r.text, to)) return { text: r.text, via: 'model', verified: Boolean(r.reviewed), engine: r.engine, grounding: r.grounding }
    } catch { /* fall through to the browser-side services */ }
  }

  if (!f) throw new TranslateError('network', 'fetch unavailable')
  // Words typed or heard in English letters cannot be sent as Malayalam/Hindi/Tamil: the service would guess.
  if (from !== 'en' && !inScript(text, from)) throw new TranslateError('unreliable', `input is not ${from} script`)
  let prepared = from === 'ml' ? normalizeManglish(text) : text
  const pivoting = (from === 'ml' && to !== 'en') || (to === 'ml' && from !== 'en')
  prepared = applyGlossary(prepared, from, pivoting ? 'en' : to, trade)
  const call = (t, a, b) => (API_URL ? libreTranslate(t, a, b, f) : myMemory(t, a, b, f))
  try {
    // Direct Malayalam <-> Hindi/Tamil pairs are thin in free translation memories, so go through English,
    // which is much better covered. Both hops use the same service.
    if (pivoting) {
      const mid = await call(prepared, from, 'en')
      assertReliable(text, mid, 'en')
      // Drop the "(mathi)" style notes added for the English hop. The English is sent as plain English, without
      // Hindi/Tamil words mixed in, which free services handle badly.
      const out = await call(mid.replace(/\s*\([A-Za-z ]+\)/g, ''), 'en', to)
      assertReliable(mid, out, to)
      return { text: out, via: 'model', verified: false, pivot: mid }
    }
    const out = await call(prepared, from, to)
    assertReliable(text, out, to)
    return { text: out, via: 'model', verified: false }
  } catch (e) {
    if (e instanceof TranslateError) throw e
    throw new TranslateError('network', e.message)
  }
}
