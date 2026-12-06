import React, { useState } from 'react'
import { S, TRADE_NAMES, LANG_NAMES } from '../i18n.js'
import { TRADES, LANGS } from '../lib/phrases.js'
import { speak, stopSpeaking } from '../lib/speech.js'
import { Bi, BigButton, Hero } from '../ui.jsx'
import { Icon, TRADE_ICON } from '../icons.jsx'
import Mascot from '../Mascot.jsx'

const NATIVE_NAME = { en: 'English', hi: 'हिन्दी', ta: 'தமிழ்' }

// First run, in four steps: what the app is, saving corrections, your work, your customer's language.
// Settings re-opens it at the work step (2) or the language step (3).
export default function Welcome({ profile, startStep = 0, onDone, onCancel }) {
  const [step, setStep] = useState(profile ? startStep : 0)
  const [draft, setDraft] = useState(profile || { consent: false, trade: null, lang: 'en' })
  const [noVoice, setNoVoice] = useState(false)
  const [talking, setTalking] = useState(false)

  const playNotice = async () => {
    stopSpeaking()
    setTalking(true)
    const r = await speak(S.consent.ml, 'ml')
    setTalking(false)
    setNoVoice(!r.spoken)
  }
  const choose = (consent) => { setDraft({ ...draft, consent }); setStep(2) }
  const pickTrade = (trade) => { setDraft({ ...draft, trade }); setStep(3) }
  const pickLang = (lang) => onDone({ ...draft, lang })
  // Back steps through the flow; from the first step of a settings change it returns to Settings.
  const back = () => (profile && step === startStep ? onCancel() : setStep(step - 1))
  const showBack = step > 0

  return (
    <div className="flex min-h-dvh flex-col">
      {step > 0 && (
        <>
          <div className="kasavu" aria-hidden="true" />
          <div className="flex h-14 items-center justify-between px-2">
            {showBack ? (
              <button type="button" onClick={back} aria-label="തിരികെ Back" className="flex h-12 w-12 items-center justify-center rounded-full text-ink active:bg-surface2">
                <Icon name="back" size={24} />
              </button>
            ) : <span className="w-12" />}
            {step > 0 && (
              <div className="flex items-center gap-1.5" role="img" aria-label={`${S.step.en} ${step} / 3`}>
                {[1, 2, 3].map((i) => (
                  <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-6 bg-primary' : i < step ? 'w-1.5 bg-primary/50' : 'w-1.5 bg-line'}`} />
                ))}
              </div>
            )}
            <span className="w-12" />
          </div>
        </>
      )}

      {step === 0 && (
        <section key="s0" className="flex flex-1 flex-col" aria-label="Welcome">
          <Hero>
            <div className="enter px-6 pb-6 pt-14">
              <Mascot size={52} onPrimary />
              <h1 className="mt-4 text-[2.5rem] font-semibold leading-none tracking-tight">{S.appName.ml}</h1>
              <p className="mt-2 text-lg opacity-85">{S.appName.en} · {S.tagline.en}</p>
            </div>
          </Hero>
          <div className="flex flex-1 flex-col px-6 pb-6">
            <div className="bridge rounded-3xl border border-line p-5">
              <p className="text-2xl font-semibold leading-tight">മലയാളം</p>
              <svg width="20" height="28" viewBox="0 0 20 28" className="my-2 ml-1 text-gold" aria-hidden="true">
                <path d="M10 1v24M4 19l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <p className="text-2xl font-semibold leading-tight">
                {LANGS.map((l, i) => <span key={l} lang={l}>{i > 0 && <span className="text-muted"> · </span>}{NATIVE_NAME[l]}</span>)}
              </p>
            </div>
            <p className="mt-5 text-lg leading-relaxed">{S.introLine.ml}</p>
            <p className="mt-2 text-sm text-muted">{S.introLine.en}</p>
            <BigButton icon="play" s={S.start} onClick={() => setStep(1)} className="mt-auto w-full" />
          </div>
        </section>
      )}

      {step === 1 && (
        <section key="s1" className="enter flex flex-1 flex-col gap-3 px-5 pb-6" aria-label="Consent">
          <div className="rounded-2xl border border-line bg-surface p-4">
            <div className="flex items-start gap-3">
              <p className="flex-1 text-lg leading-relaxed">{S.consent.ml}</p>
              <button type="button" onClick={playNotice} aria-label={`${S.listenNotice.ml} ${S.listenNotice.en}`} className="btn btn-soft flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
                {talking ? <Mascot mood="speaking" size={22} /> : <Icon name="speaker" size={22} />}
              </button>
            </div>
            <p className="mt-2 text-sm text-muted">{S.consent.en}</p>
            {noVoice && <p className="mt-2 text-sm text-muted">{S.noVoice.ml} / {S.noVoice.en}</p>}
          </div>
          <div className="mt-auto flex flex-col gap-3 pt-4">
            <div>
              <Bi s={S.saveQ} mlClass="text-xl" />
              <p className="mt-1 text-sm text-muted">{S.eitherWay.ml} {S.eitherWay.en}</p>
            </div>
            <BigButton icon="check" s={S.allow} onClick={() => choose(true)} />
            <BigButton tone="soft" icon="close" s={S.deny} onClick={() => choose(false)} />
          </div>
        </section>
      )}

      {step === 2 && (
        <section key="s2" className="enter flex flex-col gap-4 px-5 pb-6" aria-label="Choose trade">
          <Bi s={S.pickTrade} mlClass="text-2xl" />
          <div className="grid grid-cols-2 gap-3">
            {TRADES.map((t) => {
              const on = draft.trade === t
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => pickTrade(t)}
                  aria-pressed={on}
                  className={`btn flex min-h-36 flex-col items-start justify-between rounded-2xl border p-4 text-left ${on ? 'border-primary bg-surface ring-1 ring-primary' : 'border-line bg-surface'}`}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface2 text-primary"><Icon name={TRADE_ICON[t]} size={24} /></span>
                  <Bi s={TRADE_NAMES[t]} />
                </button>
              )
            })}
          </div>
        </section>
      )}

      {step === 3 && (
        <section key="s3" className="enter flex flex-col gap-4 px-5 pb-6" aria-label="Choose language">
          <Bi s={S.pickLang} mlClass="text-2xl" />
          <div className="divide-y divide-rule overflow-hidden rounded-2xl border border-line bg-surface">
            {LANGS.map((l) => {
              const on = draft.lang === l && Boolean(profile)
              return (
                <button key={l} type="button" onClick={() => pickLang(l)} aria-pressed={on} className="flex min-h-20 w-full items-center gap-4 px-4 text-left active:bg-surface2">
                  <span className="min-w-0 flex-1">
                    <span lang={l} className="block text-2xl font-semibold leading-tight">{NATIVE_NAME[l]}</span>
                    <span className="block text-sm text-muted">{LANG_NAMES[l].ml} · {LANG_NAMES[l].en}</span>
                  </span>
                  {on ? <Icon name="check" size={22} className="text-primary" /> : <Icon name="chevron" size={18} className="text-muted" />}
                </button>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
