import React from 'react'
import { S, TRADE_NAMES, LANG_NAMES } from '../i18n.js'
import { Icon, TRADE_ICON } from '../icons.jsx'
import { Bi, Kasavu } from '../ui.jsx'
import Mascot from '../Mascot.jsx'
import ThemeToggle from '../ThemeToggle.jsx'
import { load } from '../lib/storage.js'
import { LEVELS, levelStats } from '../lib/learn.js'

function ProgressRing({ value, total }) {
  const r = 26
  const c = 2 * Math.PI * r
  const pct = total ? value / total : 0
  return (
    <svg width="68" height="68" viewBox="0 0 68 68" role="img" aria-label={`${value}/${total}`}>
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--c-line)" strokeWidth="7" />
      <circle cx="34" cy="34" r={r} fill="none" stroke="var(--c-primary)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 34 34)" />
      <text x="34" y="39" textAnchor="middle" fontSize="15" fontWeight="700" fill="var(--c-ink)">{value}/{total}</text>
    </svg>
  )
}

export default function Home({ profile, theme, ai, onTalk, onLearn, onDemo, onOffline, onChange }) {
  const progress = load('progress', {})[profile.trade] || {}
  const totals = LEVELS.reduce((a, lv) => {
    const s = levelStats(profile.trade, lv, progress)
    return { passed: a.passed + s.passed, total: a.total + s.total }
  }, { passed: 0, total: 0 })

  return (
    <div className="flex h-dvh flex-col overflow-y-auto">
      <Kasavu />
      <div className="flex items-center gap-3 pl-5 pr-3 pt-3">
        <Mascot mood="idle" size={56} />
        <div className="flex-1">
          <h1 className="font-hand text-3xl leading-tight">{S.namaskaram.ml}</h1>
          <p className="text-sm text-muted">{S.namaskaram.en}</p>
        </div>
        <ThemeToggle pref={theme[0]} onChange={theme[1]} />
      </div>

      <div className="px-5 pt-4">
        <button type="button" onClick={onChange} className="btn btn-soft flex min-h-16 w-full items-center gap-3 rounded-[24px] px-4 py-3 text-left" aria-label={`${S.changeWork.ml} ${S.changeWork.en}`}>
          <Icon name={TRADE_ICON[profile.trade]} size={30} className="shrink-0 text-link" />
          <span className="min-w-0 flex-1">
            <span className="block text-lg font-semibold leading-snug">{TRADE_NAMES[profile.trade].ml} → {LANG_NAMES[profile.lang].ml}</span>
            <span className="block text-sm opacity-80">{TRADE_NAMES[profile.trade].en} → {LANG_NAMES[profile.lang].en}</span>
          </span>
          <span className="shrink-0 text-right text-sm font-semibold text-link underline">{S.change.ml}<span className="block font-normal">{S.change.en}</span></span>
        </button>
      </div>

      {ai?.online && (
        <p className="mx-5 mt-3 rounded-2xl bg-surface2 px-3 py-1 text-sm text-link" data-testid="ai-chip">
          Open models on{ai.fake ? ' (test mode)' : ''}
        </p>
      )}

      {/* Actions sit at the bottom, Talk last, where the thumb rests when the phone is held in one hand. */}
      <div className="mt-auto flex flex-col gap-3 px-5 pb-5 pt-6">
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onDemo} className="btn btn-soft enter flex min-h-24 flex-col items-start justify-between rounded-[26px] p-4 text-left" style={{ animationDelay: '.16s' }}>
            <Icon name="play" size={28} className="text-link" />
            <Bi s={S.demo} />
          </button>
          <button type="button" onClick={onOffline} className="btn btn-soft enter flex min-h-24 flex-col items-start justify-between rounded-[26px] p-4 text-left" style={{ animationDelay: '.12s' }}>
            <Icon name="wifioff" size={28} className="text-link" />
            <Bi s={S.offline} />
          </button>
        </div>

        <button type="button" onClick={onLearn} className="btn btn-soft enter flex min-h-24 items-center gap-4 rounded-[28px] p-5 text-left" style={{ animationDelay: '.06s' }}>
          <ProgressRing value={totals.passed} total={totals.total} />
          <span className="flex-1"><Bi s={S.learn} mlClass="text-3xl" enClass="text-base" /></span>
          <Icon name="book" size={30} className="text-link" />
        </button>

        <button type="button" onClick={onTalk} className="btn btn-primary enter relative flex min-h-32 items-center gap-4 overflow-hidden rounded-[28px] p-5 text-left">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-on-primary text-primary"><Icon name="mic" size={44} /></span>
          <Bi s={S.talk} mlClass="text-3xl" enClass="text-base" />
        </button>
      </div>
    </div>
  )
}
