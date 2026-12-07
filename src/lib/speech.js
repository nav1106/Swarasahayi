import { aiOn, aiTranscribe, aiSpeechAudio, markDown } from './aiServer.js'

export const LANG_CODES = { ml: 'ml-IN', en: 'en-IN', hi: 'hi-IN', ta: 'ta-IN' }

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null

const canRecord = () => typeof window !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined'
export const speechSupported = () => Boolean(Recognition) || (aiOn('asr') && canRecord())
export const speakSupported = () => (typeof window !== 'undefined' && 'speechSynthesis' in window) || aiOn('tts')

export class SpeechError extends Error {
  constructor(code) {
    super(code)
    this.code = code // unsupported | mic-denied | network | lang | aborted
  }
}

// Listen once. Resolves with up to 3 alternatives; an empty list means nothing was heard.
// Recording stops after `silenceMs` without new speech.
function listenBrowser(lang, { onInterim, onRecognizer, silenceMs = 3500, maxMs = 45000, firstWordMs = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!Recognition) return reject(new SpeechError('unsupported'))
    const rec = new Recognition()
    rec.lang = LANG_CODES[lang] || lang
    rec.interimResults = true
    // Keep listening through pauses; we stop it ourselves after `silenceMs` of quiet (or the Stop button).
    rec.continuous = true
    rec.maxAlternatives = 3
    onRecognizer?.(rec)
    let last = Date.now()
    let result = []
    let settled = false
    const done = (fn, v) => { if (settled) return; settled = true; clearInterval(timer); clearTimeout(cap); fn(v) }
    const started = Date.now()
    const timer = setInterval(() => {
      const quiet = Date.now() - last
      if (result.length ? quiet > silenceMs : Date.now() - started > firstWordMs) rec.stop()
    }, 250)
    const cap = setTimeout(() => rec.stop(), maxMs)
    rec.onresult = (e) => {
      last = Date.now()
      // Rebuild the whole sentence from every segment so far (safe against repeated events on Android).
      const segs = Array.from(e.results)
      const lastSeg = segs[segs.length - 1]
      const head = segs.slice(0, -1).map((r) => r[0].transcript.trim()).filter(Boolean).join(' ')
      const finals = segs.filter((r) => r.isFinal && r[0].confidence > 0)
      const conf = finals.length ? finals.reduce((n, r) => n + r[0].confidence, 0) / finals.length : lastSeg[0].confidence
      result = Array.from(lastSeg).map((a, i) => ({ transcript: [head, a.transcript.trim()].filter(Boolean).join(' '), confidence: i === 0 ? conf : a.confidence }))
      if (!lastSeg.isFinal || segs.length > 1) onInterim?.(result[0]?.transcript || '')
    }
    rec.onerror = (e) => {
      if (e.error === 'no-speech') return done(resolve, { alternatives: [] })
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') return done(reject, new SpeechError('mic-denied'))
      if (e.error === 'network') return done(reject, new SpeechError('network'))
      if (e.error === 'language-not-supported') return done(reject, new SpeechError('lang'))
      if (e.error === 'aborted') return done(reject, new SpeechError('aborted'))
      done(resolve, { alternatives: [] })
    }
    rec.onend = () => done(resolve, { alternatives: result.filter((a) => a.transcript) })
    try { rec.start() } catch { done(reject, new SpeechError('aborted')) }
  })
}

// Open-model path: record the mic, stop after a pause (simple volume gate), send the clip to the AI server.
// Same controller and result shape as the browser path, so the screens do not care which one ran.
function listenServer(lang, { onRecognizer, onStopped, silenceMs = 3500, maxMs = 45000, firstWordMs = 10000 } = {}) {
  return new Promise((resolve, reject) => {
    let stream, ctx, recorder, timer, cap
    const chunks = []
    let settled = false
    const cleanup = () => { clearInterval(timer); clearTimeout(cap); stream?.getTracks().forEach((t) => t.stop()); ctx?.close?.().catch(() => {}) }
    const fail = (e) => { if (settled) return; settled = true; cleanup(); reject(e) }
    navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true } }).then((s) => {
      stream = s
      const Ctx = window.AudioContext || window.webkitAudioContext
      ctx = new Ctx()
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 1024
      ctx.createMediaStreamSource(s).connect(analyser)
      const buf = new Float32Array(analyser.fftSize)
      recorder = new MediaRecorder(s)
      recorder.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data) }
      recorder.onstop = async () => {
        cleanup()
        onStopped?.() // recording is over; what follows is the server transcribing, not listening
        if (settled) return
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })
        if (!heard || blob.size < 1500) { settled = true; return resolve({ alternatives: [] }) }
        try {
          const r = await aiTranscribe(blob, lang)
          settled = true
          resolve({ alternatives: r.text?.trim() ? [{ transcript: r.text.trim(), confidence: r.confidence ?? 0.9 }] : [] })
        } catch (e) {
          settled = true
          markDown('asr')
          reject(new SpeechError('network'))
        }
      }
      onRecognizer?.({ stop: () => { if (recorder.state !== 'inactive') recorder.stop() } })
      let heard = false
      let lastLoud = Date.now()
      const started = Date.now()
      let floor = null
      recorder.start()
      timer = setInterval(() => {
        analyser.getFloatTimeDomainData(buf)
        const rms = Math.sqrt(buf.reduce((n, v) => n + v * v, 0) / buf.length)
        if (floor === null) floor = rms
        floor = Math.min(floor * 1.002 + 0.0001, rms || floor) // slow-moving background estimate
        const loud = rms > Math.max(0.02, floor * 2.5)
        if (loud) { heard = true; lastLoud = Date.now() }
        const quiet = Date.now() - lastLoud
        if ((heard ? quiet > silenceMs : Date.now() - started > firstWordMs) && recorder.state !== 'inactive') recorder.stop()
      }, 100)
      cap = setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop() }, maxMs)
    }).catch((e) => fail(new SpeechError(e?.name === 'NotAllowedError' || e?.name === 'SecurityError' ? 'mic-denied' : 'aborted')))
  })
}

// Prefer the open models when the AI server is up; if they fail mid-use, fall back to the browser's recogniser.
export async function listen(lang, opts = {}) {
  if (aiOn('asr') && canRecord()) {
    try { return await listenServer(lang, opts) } catch (e) {
      if (!(e instanceof SpeechError) || e.code !== 'network' || !Recognition) throw e
    }
  }
  return listenBrowser(lang, opts)
}

let aiAudio = null
async function speakServer(text, lang, rate) {
  const blob = await aiSpeechAudio(text, lang, rate < 0.8)
  const url = URL.createObjectURL(blob)
  return new Promise((resolve) => {
    const a = new Audio(url)
    aiAudio = a
    const end = (v) => { URL.revokeObjectURL(url); if (aiAudio === a) aiAudio = null; resolve(v) }
    a.onended = () => end({ spoken: true })
    a.onerror = () => end({ spoken: false, reason: 'error' })
    a.play().catch(() => end({ spoken: false, reason: 'error' }))
  })
}

function loadVoices() {
  return new Promise((resolve) => {
    const have = window.speechSynthesis.getVoices()
    if (have.length) return resolve(have)
    const t = setTimeout(() => resolve(window.speechSynthesis.getVoices()), 1000)
    window.speechSynthesis.onvoiceschanged = () => { clearTimeout(t); resolve(window.speechSynthesis.getVoices()) }
  })
}

// Speak text. Resolves { spoken: false, reason: 'no-voice' } if the device has no voice for the language.
// Slow mode says one word at a time with a pause between words. Many phone voices ignore the speech-rate setting,
// so slowing the rate alone sounds almost the same as normal; separating the words is clearly slower everywhere.
let speakToken = 0
export async function speak(text, lang, { rate = 0.95, slow = false } = {}) {
  const mine = ++speakToken
  const wantSlow = slow || rate < 0.8
  if (aiOn('tts')) {
    try { const r = await speakServer(text, lang, wantSlow ? 0.5 : rate); if (r.spoken) return r } catch { /* use the browser voice */ }
  }
  if (!wantSlow) return speakBrowser(text, lang, rate)
  const words = String(text).split(/\s+/).filter(Boolean)
  if (words.length <= 1) return speakBrowser(text, lang, 0.5)
  let last = { spoken: true }
  for (const w of words) {
    if (mine !== speakToken) return { spoken: false, reason: 'stopped' }
    last = await speakBrowser(w, lang, 0.55)
    if (!last.spoken) return last
    await new Promise((r) => setTimeout(r, 120))
  }
  return last
}

async function speakBrowser(text, lang, rate) {
  if (!('speechSynthesis' in window)) return { spoken: false, reason: 'unsupported' }
  const code = LANG_CODES[lang] || lang
  const voices = await loadVoices()
  const voice = voices.find((v) => v.lang.replace('_', '-').toLowerCase() === code.toLowerCase())
    || voices.find((v) => v.lang.toLowerCase().startsWith(code.slice(0, 2).toLowerCase()))
  window.speechSynthesis.cancel()
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text)
    // Android Chrome often hides installed voices from getVoices(); asking by language code alone still works there.
    if (voice) u.voice = voice
    u.lang = voice ? voice.lang : code
    u.rate = rate
    let started = false
    let timer = null
    if (!voice) {
      timer = setTimeout(() => { if (!started) { window.speechSynthesis.cancel(); resolve({ spoken: false, reason: 'no-voice' }) } }, 2500)
    }
    u.onstart = () => { started = true; if (timer) clearTimeout(timer) }
    u.onend = () => { if (timer) clearTimeout(timer); resolve(started || voice ? { spoken: true } : { spoken: false, reason: 'no-voice' }) }
    u.onerror = () => { if (timer) clearTimeout(timer); resolve({ spoken: false, reason: voice ? 'error' : 'no-voice' }) }
    window.speechSynthesis.speak(u)
  })
}

export const stopSpeaking = () => {
  speakToken++
  try { aiAudio?.pause(); aiAudio = null } catch { /* nothing playing */ }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel()
}
