// Optional "open models" server (ai-server/). The app works fully without it: when it is missing or a call
// fails, every caller falls back to the browser services and the offline phrase bank. Nothing here ever throws
// into the UI for an availability problem; it marks the service down and the caller carries on.
import { useSyncExternalStore } from 'react'

const RAW = import.meta.env?.VITE_AI_SERVER_URL
export const AI_BASE = RAW ? String(RAW).replace(/\/+$/, '') : '/ai' // empty means default
export const AI_ENABLED = AI_BASE !== '' && AI_BASE.toLowerCase() !== 'off'
const HEALTH_TTL = 30000
const DOWN_FOR = 60000 // a service that just failed is not retried for a minute

let fetchImpl = null
export const setAiFetch = (f) => { fetchImpl = f }
const doFetch = (...a) => (fetchImpl || globalThis.fetch.bind(globalThis))(...a)

let state = { online: false, services: {}, checked: 0 }
const downUntil = {}
const listeners = new Set()
const emit = (next) => { state = next; listeners.forEach((l) => l()) }

export const aiStatus = () => state
export const aiOn = (service) => AI_ENABLED && state.online && Boolean(state.services[service]?.enabled) && !(downUntil[service] > Date.now())
export const markDown = (service) => { downUntil[service] = Date.now() + DOWN_FOR; emit({ ...state }) }
export const resetAi = () => { for (const k of Object.keys(downUntil)) delete downUntil[k]; emit({ online: false, services: {}, checked: 0 }) }

function withTimeout(ms, signal) {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), ms)
  signal?.addEventListener?.('abort', () => ctl.abort())
  return { signal: ctl.signal, done: () => clearTimeout(t) }
}

export async function checkHealth() {
  if (!AI_ENABLED) return state
  const to = withTimeout(2500)
  try {
    const res = await doFetch(`${AI_BASE}/health`, { signal: to.signal })
    const data = res.ok ? await res.json() : null
    // A static host answers /ai/health with index.html, so insist on real JSON with our shape.
    if (!data || data.ok !== true || typeof data.services !== 'object') throw new Error('not the ai server')
    emit({ online: true, services: data.services, checked: Date.now(), fake: Boolean(data.fake) })
  } catch {
    emit({ online: false, services: {}, checked: Date.now() })
  } finally { to.done() }
  return state
}

let timer = null
export function initAi() {
  if (!AI_ENABLED || timer) return
  checkHealth()
  timer = setInterval(checkHealth, HEALTH_TTL)
}

export function useAi() {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb) }, aiStatus, aiStatus)
}

export class AiError extends Error {}

async function call(service, path, init, ms) {
  const to = withTimeout(ms, init?.signal)
  try {
    const res = await doFetch(`${AI_BASE}${path}`, { ...init, signal: to.signal })
    if (res.status === 422) throw new AiError('rejected') // bad input is not an outage
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return res
  } catch (e) {
    if (!(e instanceof AiError)) markDown(service)
    throw e instanceof AiError ? e : new AiError(e.message)
  } finally { to.done() }
}

const json = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export async function aiTranscribe(blob, lang, { signal } = {}) {
  const fd = new FormData()
  fd.append('file', blob, 'speech.webm')
  fd.append('lang', lang)
  const res = await call('asr', '/asr', { method: 'POST', body: fd, signal }, 60000)
  return res.json() // { text, confidence, model }
}

export async function aiTranslate(text, source, target, trade) {
  const res = await call('mt', '/translate', json({ text, source, target, trade: trade || null }), 30000)
  return res.json() // { text, engine, reviewed, grounding }
}

export async function aiSpeechAudio(text, lang, slow = false) {
  const res = await call('tts', '/tts', json({ text, lang, slow }), 45000)
  return res.blob()
}

// Second opinion only. Fails open (null) because the keyword filter in moderation.js stays authoritative.
export async function aiModerate(text, lang) {
  if (!aiOn('llm')) return null
  try { return await (await call('llm', '/moderate', json({ text, lang }), 6000)).json() } catch { return null }
}

export async function aiTutor(target, heard) {
  if (!aiOn('llm')) return null
  try { return (await (await call('llm', '/tutor', json({ target, heard }), 20000)).json()).hint || null } catch { return null }
}
