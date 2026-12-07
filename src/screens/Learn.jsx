import React, { useEffect, useRef, useState } from 'react'
import { S, TRADE_NAMES } from '../i18n.js'
import { lessonPhrases } from '../lib/phrases.js'
import { LEVELS, MAX_TRIES, PASS_SCORE, isLevelUnlocked, levelStats, scoreAttempt, wordDiff } from '../lib/learn.js'
import { listen, speak, speechSupported, stopSpeaking } from '../lib/speech.js'
import { load, save } from '../lib/storage.js'
import { aiTutor } from '../lib/aiServer.js'
import { Bi, BigButton, Banner, Header, BackButton } from '../ui.jsx'
import { Icon } from '../icons.jsx'
import Mascot from '../Mascot.jsx'

export default function Learn({ profile, onBack }) {
  const [progress, setProgress] = useState(() => load('progress', {})[profile.trade] || {})
  const [level, setLevel] = useState(null)
  const [index, setIndex] = useState(0)
  const [tries, setTries] = useState(0)
  const [result, setResult] = useState(null) // { passed, heard, score }
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false) // recording is over; the answer is being transcribed and scored
  const [banner, setBanner] = useState(null)

  // The mic is a switch, as on Talk: tap to start, tap again to stop. It also stops by itself after a pause.
  const recRef = useRef(null)
  const stopListening = () => { try { recRef.current?.stop() } catch { /* already stopped */ } }
  useEffect(() => () => { stopSpeaking(); try { recRef.current?.stop() } catch { /* nothing running */ } }, [])

  const record = (id, patch) => {
    const next = { ...progress, [id]: { ...progress[id], ...patch } }
    setProgress(next)
    const all = load('progress', {})
    save('progress', { ...all, [profile.trade]: next })
  }

  const phrases = level ? lessonPhrases(profile.trade, level) : []
  const phrase = phrases[index]

  const hear = async (slow = false) => {
    const r = await speak(phrase.en, 'en', slow ? { slow: true } : { rate: 0.9 })
    if (!r.spoken && r.reason === 'no-voice') setBanner({ kind: 'info', s: S.noVoice })
  }

  const attempt = async () => {
    setBanner(null)
    setResult(null)
    setListening(true)
    try {
      const { alternatives } = await listen('en', { silenceMs: 2500, onRecognizer: (r) => { recRef.current = r }, onStopped: () => { setListening(false); setBusy(true) } })
      recRef.current = null
      // Nothing heard (for example the mic was stopped at once): no penalty, just try again.
      if (!alternatives.length) { setResult({ passed: false, score: 0, heard: '', diff: null }); return }
      const score = alternatives.length ? scoreAttempt(phrase.en, alternatives) : 0
      const passed = score >= PASS_SCORE
      const used = tries + 1
      setTries(used)
      setResult({ passed, score, heard: alternatives[0]?.transcript || '', diff: passed ? null : wordDiff(alternatives[0]?.transcript || '', phrase.en) })
      if (passed) record(phrase.id, { passed: true, retry: false })
      else {
        if (used >= MAX_TRIES) record(phrase.id, { retry: true })
        // Optional coaching hint from the open LLM; the screen works the same without it.
        aiTutor(phrase.en, alternatives[0]?.transcript || '').then((hint) => { if (hint) setResult((r) => (r && !r.passed ? { ...r, hint } : r)) })
        hear(true) // replay slowly in the background so the screen is never held up by it
      }
    } catch (e) {
      setBanner({ kind: 'error', s: e.code === 'mic-denied' ? S.micDenied : e.code === 'unsupported' ? S.micUnsupported : S.voiceService })
    } finally {
      recRef.current = null
      setListening(false)
      setBusy(false)
    }
  }

  const next = () => {
    setResult(null)
    setTries(0)
    setBanner(null)
    if (index + 1 >= phrases.length) window.history.back()
    else setIndex(index + 1)
  }

  const start = (lv) => {
    window.history.pushState({ screen: 'learn', options: {}, level: lv }, '')
    setLevel(lv); setIndex(0); setTries(0); setResult(null)
  }
  // The phone's Back button leaves a level instead of leaving the app.
  useEffect(() => {
    const onPop = (e) => { setLevel(e.state?.level ?? null); setIndex(0); setTries(0); setResult(null); setBanner(null) }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // ---- Level path ----
  if (!level) {
    const totals = LEVELS.reduce((acc, lv) => {
      const st = levelStats(profile.trade, lv, progress)
      return { passed: acc.passed + st.passed, total: acc.total + st.total }
    }, { passed: 0, total: 0 })
    return (
      <div className="flex min-h-dvh flex-col">
        <Header
          left={<BackButton onClick={onBack} />}
          title={<div className="text-base font-semibold">{S.learn.ml}<span className="block text-xs font-normal text-muted">{S.learn.en} · {TRADE_NAMES[profile.trade].en}</span></div>}
        />
        <div className="flex flex-col px-4 py-5">
          <div className="bridge mb-6 flex items-center gap-4 rounded-3xl border border-line p-5">
            <ProgressRing value={totals.passed} total={totals.total} />
            <div className="flex-1">
              <Bi s={S.yourProgress} mlClass="text-xl" />
              <p className="mt-1 text-sm text-muted">{TRADE_NAMES[profile.trade].ml} · {TRADE_NAMES[profile.trade].en}</p>
            </div>
          </div>
          {LEVELS.map((lv, i) => {
            const stats = levelStats(profile.trade, lv, progress)
            const open = isLevelUnlocked(profile.trade, lv, progress)
            const complete = stats.total > 0 && stats.passed === stats.total
            const nextLocked = !open && i > 0 && isLevelUnlocked(profile.trade, LEVELS[i - 1], progress)
            return (
              <div key={lv} className="flex gap-3">
                <div className="flex flex-col items-center pt-4">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-semibold ${complete ? 'bg-primary text-on-primary' : open ? 'border-2 border-primary bg-surface text-primary' : 'bg-surface2 text-muted'}`}>
                    {complete ? <Icon name="check" size={20} strokeWidth={2.5} /> : open ? lv : <Icon name="lock" size={18} />}
                  </span>
                  {i < LEVELS.length - 1 && <span className="my-1 w-px flex-1 bg-line" style={{ minHeight: 24 }} aria-hidden="true" />}
                </div>
                <div className={`enter mb-3 flex-1 rounded-2xl border p-4 ${open ? 'border-line bg-surface' : 'border-rule bg-transparent'}`} style={{ animationDelay: `${i * 0.06}s` }}>
                  <div className="flex items-start justify-between gap-2">
                    <Bi s={S.levels[lv - 1]} mlClass={`text-xl ${open ? '' : 'text-muted'}`} />
                    <span className="flex shrink-0 gap-0.5 pt-1 text-gold" aria-label={`${stats.passed}/${stats.total}`}>
                      {Array.from({ length: stats.total }).map((_, k) => (
                        <Icon key={k} name="star" size={16} className={k < stats.passed ? 'fill-current' : 'opacity-40'} />
                      ))}
                    </span>
                  </div>
                  {open && <BigButton icon="play" s={S.learn} onClick={() => start(lv)} className="mt-3 w-full" />}
                  {nextLocked && <p className="mt-2 text-sm text-muted">{S.lockedHint.ml}<span className="block text-xs">{S.lockedHint.en}</span></p>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // ---- Practice one phrase ----
  const stats = levelStats(profile.trade, level, progress)
  const done = progress[phrase.id]?.passed
  const outOfTries = !result?.passed && tries >= MAX_TRIES
  const mood = listening ? 'listening' : result?.passed ? 'happy' : result ? 'oops' : 'idle'

  // The big button always speaks, even after a pass. Next unlocks once the phrase is passed (or after 3 misses).
  const canNext = Boolean(result?.passed || outOfTries || done)
  const canSpeak = speechSupported()
  const speakAction = canSpeak
    ? listening
      ? { icon: 'stop', s: S.stop, onClick: stopListening, disabled: false }
      : busy
        ? { icon: 'mic', s: S.checking, onClick: () => {}, disabled: true }
        : { icon: 'mic', s: S.sayIt, onClick: attempt, disabled: false }
    : { icon: 'check', s: S.iSaidIt, onClick: () => { record(phrase.id, { passed: true }); setResult({ passed: true, score: 1, heard: '' }) }, disabled: false }
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <Header
        left={<BackButton onClick={() => window.history.back()} />}
        title={<div className="text-base font-semibold">{S.levels[level - 1].ml}<span className="block text-xs font-normal text-muted">{S.levels[level - 1].en} · {index + 1}/{phrases.length}</span></div>}
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 [&>*]:shrink-0">
        <div className="flex gap-1" role="progressbar" aria-valuenow={index + 1} aria-valuemax={phrases.length}>
          {phrases.map((p, i) => (
            <span key={p.id} className={`h-1 flex-1 rounded-full ${i === index ? 'bg-primary' : progress[p.id]?.passed ? 'bg-gold' : 'bg-rule'}`} />
          ))}
        </div>

        <div key={phrase.id} className="enter bridge rounded-3xl border border-line p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">English</p>
          <p className="mt-1 text-3xl font-semibold leading-tight">{phrase.en}</p>
          <p className="mt-4 border-t border-rule pt-4 text-xl">{phrase.ml}</p>
          <p className="mt-3 inline-block rounded-lg bg-surface2 px-3 py-1 text-lg text-link">{phrase.pron}</p>
        </div>

        {/* What happened, only while listening or after an attempt; the next step is named above the bar. */}
        <div className="flex min-h-10 items-center gap-2 px-1" role="status">
          {(listening || busy || result) && <Mascot mood={mood} size={22} />}
          {listening ? <Bi s={S.listening} /> : busy ? <Bi s={S.checking} /> : result ? <Bi s={result.passed ? S.great : S.tryAgain} /> : null}
        </div>

        {result && (result.heard || !result.passed) && (
          <div className={`enter rounded-2xl border p-4 ${result.passed ? 'border-success bg-success-bg' : 'border-line bg-surface'}`}>
            {result.heard && (
              <p className="flex items-baseline justify-between gap-3">
                <span><span className="block text-xs text-muted">{S.heard.ml} · {S.heard.en}</span><span className="font-semibold">{result.heard}</span></span>
                <span className="text-lg font-semibold tabular-nums">{Math.round(result.score * 100)}%</span>
              </p>
            )}
            {result.diff?.missing.length > 0 && <p className="mt-2 text-sm"><span className="text-muted">{S.missedWords.ml} · {S.missedWords.en}: </span><span className="font-semibold">{result.diff.missing.join(', ')}</span></p>}
            {result.diff?.extra.length > 0 && <p className="mt-1 text-sm"><span className="text-muted">{S.wrongWords.ml} · {S.wrongWords.en}: </span><span className="font-semibold">{result.diff.extra.join(', ')}</span></p>}
            {result.hint && !result.passed && <p className="mt-2 text-base">{result.hint}</p>}
            {!result.passed && <p className="mt-1 text-sm text-muted">{tries}/{MAX_TRIES}</p>}
          </div>
        )}
        <Banner banner={banner} />
      </div>

      <div className="z-10 flex shrink-0 flex-col items-center gap-3 px-4 pb-4">
        <p className="text-center text-sm font-semibold">{speakAction.s.ml} <span className="font-normal text-muted">· {speakAction.s.en}</span></p>
        <button
          type="button"
          onClick={speakAction.onClick}
          disabled={speakAction.disabled}
          aria-label={`${speakAction.s.ml} ${speakAction.s.en}`}
          className={`notch relative flex h-20 w-20 items-center justify-center rounded-full bg-primary text-on-primary active:scale-[.98] disabled:opacity-60 ${listening ? 'mic-ring' : ''}`}
        >
          <Icon name={speakAction.icon} size={32} />
        </button>
        <div className="floatbar grid h-[72px] w-full grid-cols-3 items-center rounded-full px-3">
          <BarButton icon="speaker" s={S.hear} onClick={() => hear()} />
          <BarButton icon="speaker" s={S.slower} onClick={() => hear(true)} slow />
          <BarButton icon="play" s={S.next} onClick={next} disabled={!canNext} />
        </div>
        {!canNext && <p className="text-center text-xs text-muted">{S.nextLocked.ml} · {S.nextLocked.en}</p>}
      </div>
    </div>
  )
}

function BarButton({ icon, s, onClick, slow, disabled }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={`${s.ml} ${s.en}`} className="mx-auto flex h-14 w-24 flex-col items-center justify-center rounded-2xl leading-none text-bar-muted active:bg-on-bar/15 active:text-on-bar disabled:opacity-35">
      <Icon name={icon} size={slow ? 18 : 22} />
      <span className="mt-1 text-[11px] font-semibold">{s.ml}</span>
      <span className="mt-0.5 text-[10px] opacity-80">{s.en}</span>
    </button>
  )
}

function ProgressRing({ value, total }) {
  const r = 26
  const c = 2 * Math.PI * r
  const pct = total ? value / total : 0
  return (
    <svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label={`${value}/${total}`}>
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--c-rule)" strokeWidth="5" />
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--c-primary)" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 34 34)" />
      <text x="34" y="39" textAnchor="middle" fontSize="14" fontWeight="600" fill="var(--c-ink)">{value}/{total}</text>
    </svg>
  )
}
