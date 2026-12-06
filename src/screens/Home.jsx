import React from 'react'
import { S, TRADE_NAMES } from '../i18n.js'
import { Icon, TRADE_ICON } from '../icons.jsx'
import { Hero } from '../ui.jsx'
import Mascot from '../Mascot.jsx'
import { load } from '../lib/storage.js'
import { LEVELS, levelStats } from '../lib/learn.js'

const NATIVE_NAME = { en: 'English', hi: 'हिन्दी', ta: 'தமிழ்' }

// The landing page, every time the app opens: who it is, then two clear choices.
export default function Home({ profile, onTalk, onLearn, onSettings }) {
  const progress = load('progress', {})[profile.trade] || {}
  const totals = LEVELS.reduce((a, lv) => {
    const s = levelStats(profile.trade, lv, progress)
    return { passed: a.passed + s.passed, total: a.total + s.total }
  }, { passed: 0, total: 0 })

  return (
    <div className="flex min-h-dvh flex-col">
      <Hero>
        <div className="flex justify-end px-2 pt-2">
          <button type="button" onClick={onSettings} aria-label={`${S.settings.ml} ${S.settings.en}`} className="flex h-12 w-12 items-center justify-center rounded-full active:bg-on-primary/15">
            <Icon name="gear" size={22} />
          </button>
        </div>
        <div className="enter px-6 pb-6 pt-4">
          <Mascot size={52} onPrimary />
          <h1 className="mt-4 text-[2.5rem] font-semibold leading-none tracking-tight">{S.appName.ml}</h1>
          <p className="mt-2 text-lg opacity-85">{S.tagline.en}</p>
          <p className="mt-5 inline-flex items-center gap-2 rounded-full bg-on-primary/15 px-3 py-1.5 text-sm font-semibold">
            <Icon name={TRADE_ICON[profile.trade]} size={16} />
            {TRADE_NAMES[profile.trade].ml}
            <span className="opacity-60">·</span>
            <span>മലയാളം → <span lang={profile.lang}>{NATIVE_NAME[profile.lang]}</span></span>
          </p>
        </div>
      </Hero>

      <div className="flex flex-1 flex-col px-5 pb-6">
        <p className="px-1 pb-3 text-xs font-semibold uppercase tracking-wide text-muted">{S.whatToDo.ml} · {S.whatToDo.en}</p>
        <div className="flex flex-col gap-3">
          <Choice
            onClick={onTalk}
            badge={<span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary"><Icon name="mic" size={28} /></span>}
            title={S.talk}
            sub={S.talkSub}
            delay="0s"
          />
          <Choice
            onClick={onLearn}
            badge={<MiniRing value={totals.passed} total={totals.total} />}
            title={S.learn}
            sub={S.learnSub}
            delay=".06s"
          />
        </div>
      </div>
    </div>
  )
}

function Choice({ onClick, badge, title, sub, delay }) {
  return (
    <button type="button" onClick={onClick} className="btn enter flex min-h-28 w-full items-center gap-4 rounded-3xl border border-line bg-surface p-5 text-left" style={{ animationDelay: delay }}>
      {badge}
      <span className="min-w-0 flex-1">
        <span className="block text-2xl font-semibold leading-tight">{title.ml}</span>
        <span className="block text-sm font-semibold text-muted">{title.en}</span>
        <span className="mt-1.5 block text-sm leading-snug text-muted">{sub.ml} · {sub.en}</span>
      </span>
      <Icon name="chevron" size={20} className="shrink-0 text-muted" />
    </button>
  )
}

// Learn's badge doubles as its progress: a small ring around the book.
function MiniRing({ value, total }) {
  const r = 25
  const c = 2 * Math.PI * r
  const pct = total ? value / total : 0
  return (
    <span className="relative flex h-14 w-14 shrink-0 items-center justify-center text-primary" role="img" aria-label={`${value}/${total}`}>
      <svg width="56" height="56" viewBox="0 0 56 56" className="absolute inset-0" aria-hidden="true">
        <circle cx="28" cy="28" r={r} fill="var(--c-surface2)" stroke="var(--c-rule)" strokeWidth="3" />
        <circle cx="28" cy="28" r={r} fill="none" stroke="var(--c-primary)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 28 28)" />
      </svg>
      <Icon name="book" size={24} className="relative" />
    </span>
  )
}
