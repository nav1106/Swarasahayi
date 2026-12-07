import React, { useEffect, useRef, useState } from 'react'
import { S, TRADE_NAMES, LANG_NAMES } from '../i18n.js'
import { translate, TranslateError } from '../lib/translate.js'
import { checkNumbers, extractNumbers } from '../lib/numbers.js'
import { decideAction } from '../lib/confidence.js'
import { listen, speak, stopSpeaking, speechSupported } from '../lib/speech.js'
import { phrasesForTrade } from '../lib/phrases.js'
import { moderate, maskFlagged } from '../lib/moderation.js'
import { aiModerate } from '../lib/aiServer.js'
import { DEMOS } from '../lib/demos.js'
import { appendFeedback } from '../lib/storage.js'
import { Bi, BigButton, Banner, Header, BackButton } from '../ui.jsx'
import { Icon, TRADE_ICON } from '../icons.jsx'
import Mascot from '../Mascot.jsx'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const POLITE_PROMPT = {
  en: 'Please speak politely.',
  hi: 'कृपया सभ्य भाषा में बोलिए।',
  ta: 'தயவுசெய்து மரியாதையாகப் பேசுங்கள்.',
}

// The customer's mic is labelled in the customer's own language: they have never seen this phone before.
const CUSTOMER_TAP = {
  en: 'Tap to speak',
  hi: 'बोलने के लिए दबाएँ',
  ta: 'பேச தட்டவும்',
}

const NATIVE_NAME = { en: 'English', hi: 'हिन्दी', ta: 'தமிழ்' }

const REPEAT_PROMPT = {
  en: 'Please repeat slowly.',
  hi: 'कृपया धीरे दोबारा बोलिए।',
  ta: 'தயவுசெய்து மெதுவாக மீண்டும் சொல்லுங்கள்.',
}

export default function Talk({ profile, options, onBack, onSettings }) {
  const [messages, setMessages] = useState([])
  const [status, setStatus] = useState('idle') // idle | listening | working | speaking
  const [interim, setInterim] = useState('')
  const [level, setLevel] = useState(0)
  const [banner, setBanner] = useState(null)
  const [pending, setPending] = useState(null)
  const [showOffline, setShowOffline] = useState(Boolean(options.offline))
  const [showType, setShowType] = useState(!speechSupported())
  const [feedbackFor, setFeedbackFor] = useState(null)
  const [toast, setToast] = useState(null)
  const [demoRunning, setDemoRunning] = useState(false)
  // Who the mic listens to. It changes only when someone taps the switch, never on its own.
  const [speaker, setSpeaker] = useState('worker')
  const [route, setRoute] = useState({ from: 'ml', to: profile.lang }) // which way the current sentence is going
  const runRef = useRef(0) // bumped when the user stops playback, so a stale run cannot reset a newer state
  const idRef = useRef(0)
  const lastRef = useRef(null)
  const stopDemo = useRef(false)
  const endRef = useRef(null)

  const langOf = (side) => (side === 'worker' ? 'ml' : profile.lang)
  const targetOf = (side) => (side === 'worker' ? profile.lang : 'ml')

  useEffect(() => { endRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' }) }, [messages, pending, banner, showOffline, feedbackFor, toast])
  useEffect(() => {
    if (options.demo) runDemo()
    return () => { stopDemo.current = true; stopSpeaking() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const say = async (text, lang, rate) => {
    const r = await speak(text, lang, { rate })
    if (!r.spoken && r.reason === 'no-voice') setBanner({ kind: 'info', s: S.noVoice })
  }

  // Safety first: abusive, threatening or sexual words are never translated or spoken, in either direction.
  const refuse = (side, text, flagged, fromLang, toLang, key) => {
    setMessages((m) => [...m, { id: ++idRef.current, side, from: fromLang, to: toLang, src: maskFlagged(text, flagged), tgt: '', via: 'moderation', nums: { status: 'none', source: [] }, blocked: true, moderated: key }])
    // Tell a customer in their own language; the worker sees the message on screen.
    if (side === 'customer' && key === 'moderated') say(POLITE_PROMPT[profile.lang], profile.lang)
    setStatus('idle')
  }

  // Translate one utterance, check its numbers, then speak it unless the numbers are wrong.
  const proceed = async (side, text, fromLang = langOf(side)) => {
    const toLang = targetOf(side)
    const run = ++runRef.current
    lastRef.current = { side, text, fromLang }
    setRoute({ from: fromLang, to: toLang })
    setStatus('working')
    setBanner(null)
    setPending(null)
    const inCheck = moderate(text)
    if (!inCheck.ok) return refuse(side, text, inCheck.flagged, fromLang, toLang, 'moderated')
    // Optional second opinion from the open LLM (catches what a word list cannot). Fails open.
    const second = await aiModerate(text, fromLang)
    if (second?.flag) return refuse(side, text, [], fromLang, toLang, 'moderated')
    try {
      const res = await translate(text, fromLang, toLang, { trade: profile.trade })
      const outCheck = moderate(res.text)
      if (!outCheck.ok) return refuse(side, text, [], fromLang, toLang, 'moderatedOut')
      const nums = res.verified
        ? { status: extractNumbers(text).length ? 'match' : 'none', source: extractNumbers(text) }
        : checkNumbers(text, res.text, toLang)
      const blocked = nums.status === 'mismatch'
      setMessages((m) => [...m, { id: ++idRef.current, side, from: fromLang, to: toLang, src: text, tgt: res.text, via: res.via, nums, blocked }])
      if (blocked) {
        setBanner({ kind: 'error', s: S.numberUnclear })
        setStatus('idle')
        return
      }
      if (nums.status === 'unverified') setBanner({ kind: 'info', s: S.numberCheck })
      setStatus('speaking')
      await say(res.text, toLang)
    } catch (e) {
      const code = e instanceof TranslateError ? e.code : 'other'
      if (code === 'network' || code === 'quota') {
        setBanner({ kind: 'error', s: code === 'quota' ? S.quota : S.offlineNotice, retry: true })
        setShowOffline(true)
      } else if (code === 'unreliable') {
        setBanner({ kind: 'error', s: S.translateUnclear })
        setShowOffline(true)
      } else {
        setBanner({ kind: 'error', s: S.voiceService, retry: true })
      }
    } finally {
      if (run === runRef.current) setStatus('idle')
    }
  }

  // Tapping the button while a translation is spoken cuts it short, so the customer can answer at once.
  const stopPlayback = () => {
    runRef.current++
    stopSpeaking()
    setStatus('idle')
  }

  const handleResult = (side, alternatives) => {
    const top = alternatives[0]
    const action = decideAction(top?.transcript, top?.confidence)
    if (action.kind === 'ok') return proceed(side, top.transcript)
    if (action.kind === 'confirm') return setPending({ side, kind: 'confirm', alternatives, text: top.transcript })
    setPending({ side, kind: 'empty', alternatives })
    if (side === 'worker') say(S.sayAgain.ml, 'ml')
    else say(REPEAT_PROMPT[profile.lang], profile.lang)
  }

  const recRef = useRef(null)
  const stopListening = () => { try { recRef.current?.stop() } catch { /* already stopped */ } }

  const handleListen = async (side) => {
    if (status !== 'idle') return
    stopSpeaking()
    setBanner(null)
    setPending(null)
    setInterim('')
    setRoute({ from: langOf(side), to: targetOf(side) })
    setStatus('listening')
    // No separate level meter here: a second microphone stream stops Android Chrome's recognizer from hearing anything.
    try {
      const { alternatives } = await listen(langOf(side), { onInterim: setInterim, onRecognizer: (r) => { recRef.current = r }, onStopped: () => setStatus('working') })
      recRef.current = null
      setInterim('')
      setStatus('idle')
      handleResult(side, alternatives)
    } catch (e) {
      recRef.current = null
      setInterim('')
      setStatus('idle')
      const map = { 'mic-denied': S.micDenied, unsupported: S.micUnsupported, network: S.voiceService, lang: S.langUnsupported }
      if (e.code === 'unsupported') setShowType(true)
      if (e.code !== 'aborted') setBanner({ kind: 'error', s: map[e.code] || S.voiceService, retry: e.code === 'network' })
    }
  }

  const retry = () => { if (lastRef.current) proceed(lastRef.current.side, lastRef.current.text, lastRef.current.fromLang) }

  async function runDemo() {
    stopDemo.current = false
    setDemoRunning(true)
    setMessages([])
    for (const step of DEMOS[profile.trade]) {
      if (stopDemo.current) break
      await proceed(step.side, step.text, step.side === 'worker' ? 'ml' : 'en')
      await sleep(900)
    }
    setDemoRunning(false)
  }

  const sendFeedback = (reason) => {
    const m = feedbackFor
    const saved = Boolean(profile.consent)
    if (saved) appendFeedback({ reason, trade: profile.trade, from: m.from, to: m.to, src: m.src, tgt: m.tgt, via: m.via })
    setFeedbackFor(null)
    setToast(saved ? S.savedLocally : S.notSaved)
    setTimeout(() => setToast(null), 1800)
  }

  // The mic heard the wrong person: drop that line, switch speaker, and ask for it again.
  const wrongSpeaker = (m) => {
    setMessages((list) => list.filter((x) => x.id !== m.id))
    setSpeaker(m.side === 'worker' ? 'customer' : 'worker')
    setBanner({ kind: 'info', s: S.sayAgain })
  }

  const listening = status === 'listening'
  const busy = status !== 'idle'
  const mood = listening ? 'listening' : status === 'working' ? 'thinking' : status === 'speaking' ? 'speaking' : banner?.kind === 'error' ? 'oops' : 'idle'
  const isMe = speaker === 'worker'
  const idleCaption = isMe ? S.tapToSpeak : null
  const caption = listening ? S.listening : status === 'working' ? S.working : status === 'speaking' ? S.speakingStop : idleCaption

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Header
        left={<BackButton onClick={onBack} />}
        title={<div className="flex items-center justify-center gap-1.5"><Mascot size={20} /><span className="text-base font-semibold tracking-tight">{S.appName.ml}</span></div>}
        right={onSettings && (
          <button type="button" onClick={() => { stopSpeaking(); onSettings() }} aria-label={`${S.settings.ml} ${S.settings.en}`} className="flex h-12 w-12 items-center justify-center rounded-full text-ink active:bg-surface2">
            <Icon name="gear" size={22} />
          </button>
        )}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 [&>*]:shrink-0" aria-live="polite">
        {messages.length === 0 && !demoRunning && (
          <Intro profile={profile} disabled={busy} onPick={(text) => proceed('worker', text, 'ml')} />
        )}
        {messages.map((m) => (
          <Bubble key={m.id} m={m} lang={profile.lang} onRepeat={() => say(m.tgt, m.to)} onSlow={() => say(m.tgt, m.to, 0.6)} onThumbs={() => setFeedbackFor(m)} onWrong={() => wrongSpeaker(m)} />
        ))}

        {pending?.kind === 'confirm' && (
          <div className="enter rounded-2xl border border-line bg-surface p-4">
            <Bi s={S.confirmQ} />
            <p className="my-3 text-2xl font-semibold">{pending.text}</p>
            <div className="grid grid-cols-2 gap-2">
              <BigButton icon="check" s={S.yes} onClick={() => proceed(pending.side, pending.text)} />
              <BigButton tone="soft" icon="close" s={S.no} onClick={() => setPending(null)} />
            </div>
          </div>
        )}
        {pending?.kind === 'empty' && (
          <div className="enter rounded-2xl border border-line bg-surface p-4">
            <Bi s={S.sayAgain} />
            {pending.alternatives.slice(0, 2).map((a, i) => (
              <button key={i} type="button" onClick={() => proceed(pending.side, a.transcript)} className="btn btn-soft mt-3 block min-h-14 w-full rounded-xl px-4 py-2 text-left text-lg">
                <span className="block text-xs text-muted">{S.heard.ml} · {S.heard.en}</span>{a.transcript}
              </button>
            ))}
          </div>
        )}
        <Banner banner={banner} onRetry={retry} />
        {showOffline && <OfflinePhrases profile={profile} onSay={say} />}
        {feedbackFor && (
          <div className="enter flex flex-col gap-2 rounded-2xl border border-line bg-surface p-3">
            <BigButton tone="soft" s={S.wrongWord} onClick={() => sendFeedback('wrong-word')} />
            <BigButton tone="soft" s={S.wrongNumber} onClick={() => sendFeedback('wrong-number')} />
            <BigButton tone="soft" s={S.notUnderstood} onClick={() => sendFeedback('not-understood')} />
            <BigButton tone="ghost" s={S.back} onClick={() => setFeedbackFor(null)} />
          </div>
        )}
        {toast && <div className="enter rounded-2xl bg-success-bg p-3 text-center text-success" role="status"><Bi s={toast} className="text-center" /></div>}
        <div ref={endRef} />
      </div>

      <div className="z-10 shrink-0 px-4 pb-4 pt-2">
        {status === 'working' && <p className="sr-only" role="status">{S.working.en}</p>}

        {demoRunning ? (
          <BigButton tone="danger" icon="stop" s={S.stop} onClick={() => { stopDemo.current = true; stopSpeaking(); setDemoRunning(false) }} />
        ) : (
          <>
            <div role="status" className="flex min-h-12 items-center justify-center gap-2 text-center">
              <Mascot mood={mood} size={22} />
              {listening && interim
                ? <p className="text-lg font-semibold">{interim}</p>
                : caption
                  ? <Bi s={caption} className="text-center" />
                  : (
                    <span className="block leading-snug">
                      <span lang={profile.lang} className="block font-semibold">{CUSTOMER_TAP[profile.lang]}</span>
                      <span className="block text-sm opacity-70">{S.customerTurn.ml} · {S.customerTurn.en}</span>
                    </span>
                  )}
            </div>
            <div className="mt-2"><SpeakerSwitch speaker={speaker} lang={profile.lang} disabled={busy} onChange={setSpeaker} /></div>
            {showType && <TypeBox speaker={speaker} onSend={(text) => proceed(speaker, text)} disabled={busy} />}

            {/* The floating bar: type on the left, phrases on the right, the mic raised in the middle. */}
            <div className="floatbar relative mt-12 grid h-[72px] grid-cols-[1fr_6.5rem_1fr] items-center rounded-full px-3">
              <BarButton icon="keyboard" s={S.typeShort} label={`${S.typeInstead.ml} ${S.typeInstead.en}`} active={showType} onClick={() => setShowType((v) => !v)} />
              <span aria-hidden="true" />
              <BarButton icon="list" s={S.phrasesShort} label={`${S.allPhrases.ml} ${S.allPhrases.en} (${S.offlineSub.en})`} active={showOffline} onClick={() => setShowOffline((v) => !v)} />
              <button
                type="button"
                onClick={() => (listening ? stopListening() : status === 'speaking' ? stopPlayback() : handleListen(speaker))}
                disabled={status === 'working'}
                aria-pressed={listening}
                aria-label={listening ? `${S.stop.ml} ${S.stop.en}` : status === 'working' ? `${S.working.ml} ${S.working.en}` : status === 'speaking' ? `${S.speakingStop.ml} ${S.speakingStop.en}` : isMe ? `${S.tapToSpeak.ml} ${S.tapToSpeak.en}` : `${CUSTOMER_TAP[profile.lang]} (${S.customerMic.en})`}
                className={`notch absolute left-1/2 top-0 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-colors active:scale-[.98] ${isMe ? 'bg-primary text-on-primary' : 'border-2 border-primary bg-surface text-primary'} ${listening ? 'mic-ring' : ''}`}
              >
                {status === 'working'
                  ? <ScriptSwap from={route.from} to={route.to} />
                  : status === 'speaking'
                    ? <SpeakingGlyph />
                    : <Icon name={listening ? 'stop' : 'mic'} size={listening ? 30 : 34} />}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// Translating, shown inside the mic: the first letter of the speaker's script rises away and the
// listener's letter rises in, round and round, while a thin arc runs the rim. Pure CSS, so it works offline.
const FIRST_LETTER = { ml: 'അ', en: 'A', hi: 'अ', ta: 'அ' }
function ScriptSwap({ from, to }) {
  return (
    <span className="xl" aria-hidden="true">
      <svg className="xl-arc" viewBox="0 0 80 80"><circle cx="40" cy="40" r="35" /></svg>
      <span lang={from} className="xl-glyph">{FIRST_LETTER[from] || 'അ'}</span>
      <span lang={to} className="xl-glyph xl-glyph-late">{FIRST_LETTER[to] || 'A'}</span>
    </span>
  )
}

// Speaking, shown inside the mic: a speaker whose sound waves pulse outward. Tap stops it.
function SpeakingGlyph() {
  return (
    <svg className="spk" width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9v6h4l5 4V5L8 9H4z" />
      <path className="spk-w1" d="M16.5 8.5a5 5 0 0 1 0 7" />
      <path className="spk-w2" d="M19 6a8.5 8.5 0 0 1 0 12" />
    </svg>
  )
}

// One labelled control on the floating bar. Labels stay visible so no button is a guess.
function BarButton({ icon, s, label, active, onClick }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} aria-label={label} className={`mx-auto flex h-14 w-20 flex-col items-center justify-center rounded-2xl leading-none ${active ? 'bg-on-bar/15 text-on-bar' : 'text-bar-muted'}`}>
      <Icon name={icon} size={22} />
      <span className="mt-1 text-[11px] font-semibold">{s.ml}</span>
      <span className="mt-0.5 text-[10px] opacity-80">{s.en}</span>
    </button>
  )
}

// Two-part switch above the mic: who the mic listens to. Changes only on a tap.
function SpeakerSwitch({ speaker, lang, disabled, onChange }) {
  const opts = [
    { side: 'worker', ml: S.me.ml, sub: `${S.me.en} · മലയാളം` },
    { side: 'customer', ml: S.customerMic.ml, sub: `${S.customerMic.en} · ${LANG_NAMES[lang].en}` },
  ]
  return (
    <div role="radiogroup" aria-label={`${S.whoSpeaks.ml} ${S.whoSpeaks.en}`} className="grid w-full grid-cols-2 gap-1 rounded-2xl bg-surface2 p-1">
      {opts.map((o) => {
        const on = speaker === o.side
        return (
          <button
            key={o.side}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onChange(o.side)}
            className={`flex min-h-14 flex-col items-center justify-center rounded-xl px-2 leading-tight transition-colors ${on ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.12)] ring-1 ring-line' : 'text-muted'}`}
          >
            <span className="text-base font-semibold">{o.ml}</span>
            <span className="text-xs">{o.sub}</span>
          </button>
        )
      })}
    </div>
  )
}

// What an empty screen says: a "language bridge" (what goes in, what comes out), then three phrases to tap.
function Intro({ profile, disabled, onPick }) {
  const phrases = phrasesForTrade(profile.trade).slice(0, 3)
  return (
    <div className="flex flex-col gap-5 pt-1">
      <div className="bridge relative overflow-hidden rounded-3xl border border-line p-5">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted">
          <Icon name={TRADE_ICON[profile.trade]} size={16} className="text-primary" />
          {TRADE_NAMES[profile.trade].ml} · {TRADE_NAMES[profile.trade].en}
        </p>
        <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-end gap-3">
          <div>
            <p className="text-xs text-muted">{S.me.ml} · {S.me.en}</p>
            <p className="text-[1.75rem] font-semibold leading-tight">മലയാളം</p>
          </div>
          <svg width="44" height="16" viewBox="0 0 44 16" className="mb-3 text-gold" aria-hidden="true">
            <path d="M1 8h40M34 2l7 6-7 6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="text-right">
            <p className="text-xs text-muted">{S.customerMic.ml} · {S.customerMic.en}</p>
            <p lang={profile.lang} className="text-[1.75rem] font-semibold leading-tight">{NATIVE_NAME[profile.lang]}</p>
          </div>
        </div>
        <p className="mt-4 border-t border-rule pt-3 text-sm text-muted">
          {S.youSpeak.ml} {S.customerHears.ml}: {LANG_NAMES[profile.lang].ml}.
        </p>
      </div>
      {phrases.length > 0 && (
        <div>
          <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-muted">{S.quickSay.ml} · {S.quickSay.en}</p>
          <div className="divide-y divide-rule overflow-hidden rounded-2xl border border-line bg-surface">
            {phrases.map((p) => (
              <button key={p.id} type="button" disabled={disabled} onClick={() => onPick(p.ml)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-surface2 disabled:opacity-45">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface2 text-primary">
                  <Icon name="speaker" size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">{p.ml}</span>
                  <span lang={profile.lang} className="block text-sm text-muted">{p[profile.lang]}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function Bubble({ m, lang, onRepeat, onSlow, onThumbs, onWrong }) {
  const mine = m.side === 'worker'
  const who = mine ? `${S.me.ml} · ${S.me.en}` : `${S.customerMic.ml} · ${LANG_NAMES[lang].en}`
  const chip = (n, i) => {
    const tone = m.blocked ? 'bg-danger-bg text-danger' : m.nums.status === 'unverified' ? 'bg-surface2 text-ink' : 'bg-success-bg text-success'
    return (
      <span key={i} className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-semibold tabular-nums ${tone}`}>
        <Icon name={m.blocked ? 'alert' : 'check'} size={14} strokeWidth={2.5} />{n}
      </span>
    )
  }
  return (
    <div className={`enter flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[88%] rounded-2xl px-4 pb-2 pt-3 ${mine ? 'rounded-br-md bg-surface2' : 'rounded-bl-md border border-line bg-surface'} ${m.blocked ? 'ring-2 ring-danger' : ''}`}>
        <p className="flex items-center gap-1.5 text-xs font-semibold text-muted"><span className={`h-1.5 w-1.5 rounded-full ${mine ? 'bg-primary' : 'bg-gold'}`} aria-hidden="true" />{who}</p>
        <p className="mt-1 text-sm text-muted">{m.src}</p>
        {m.moderated
          ? <div className="mt-1"><Bi s={S[m.moderated]} mlClass="text-lg" /></div>
          : <p className="mt-0.5 text-xl font-semibold leading-snug">{m.blocked ? '—' : m.tgt}</p>}
        {m.nums.source.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{m.nums.source.map(chip)}</div>}
        {!m.blocked && (
          <div className="-mx-2 mt-1 flex items-center">
            <BubbleAction onClick={onRepeat} label={`${S.repeat.ml} ${S.repeat.en}`}><Icon name="speaker" size={20} /></BubbleAction>
            <BubbleAction onClick={onSlow} label={`${S.slower.ml} ${S.slower.en}`}><span className="text-sm font-semibold">{S.slower.ml}</span></BubbleAction>
            <BubbleAction onClick={onWrong} label={`${S.wrongSpeaker.ml} ${S.wrongSpeaker.en}`}><span className="text-sm font-semibold">{S.wrongSpeaker.ml}</span></BubbleAction>
            <BubbleAction onClick={onThumbs} label="Report a problem"><Icon name="thumbdown" size={18} /></BubbleAction>
          </div>
        )}
      </div>
    </div>
  )
}

function BubbleAction({ children, onClick, label }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="flex h-12 min-w-12 items-center justify-center rounded-full px-2 text-muted active:bg-bg">
      {children}
    </button>
  )
}

// Reviewed phrases that work with no network and no API: tap to see and hear the translation.
function OfflinePhrases({ profile, onSay }) {
  const phrases = phrasesForTrade(profile.trade)
  const [open, setOpen] = useState(null)
  return (
    <div className="enter max-h-80 overflow-y-auto rounded-2xl border border-line bg-surface">
      <p className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-muted">{S.allPhrases.ml} · {S.offlineSub.en}</p>
      <div className="divide-y divide-rule">
        {phrases.map((p) => (
          <div key={p.id}>
            <button type="button" className="min-h-14 w-full px-4 py-2.5 text-left active:bg-surface2" onClick={() => { setOpen(open === p.id ? null : p.id); onSay(p[profile.lang], profile.lang) }}>
              <span className="block">{p.ml}</span>
              <span className="block text-sm text-muted">{p.en}</span>
            </button>
            {open === p.id && <p className="enter mx-3 mb-3 rounded-xl bg-surface2 p-3 text-xl font-semibold">{p[profile.lang]}</p>}
          </div>
        ))}
      </div>
    </div>
  )
}

// Fallback for browsers without speech recognition, and for testing without a microphone.
// It types for whoever the speaker switch is set to.
function TypeBox({ speaker, onSend, disabled }) {
  const [text, setText] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    onSend(text.trim())
    setText('')
  }
  const who = speaker === 'worker' ? S.me : S.customerMic
  return (
    <form onSubmit={submit} className="enter mt-2 flex gap-2">
      <input value={text} onChange={(e) => setText(e.target.value)} className="min-h-14 min-w-0 flex-1 rounded-xl border border-line bg-surface px-4 text-lg text-ink" aria-label={`${who.ml} ${who.en}: ${S.typeInstead.en}`} placeholder={`${who.ml} · ${S.typeInstead.ml}`} />
      <button type="submit" disabled={disabled || !text.trim()} className="btn btn-primary flex h-14 w-14 items-center justify-center rounded-xl" aria-label={`${S.send.ml} ${S.send.en}`}><Icon name="send" size={22} /></button>
    </form>
  )
}
