import React from 'react'
import { S, TRADE_NAMES, LANG_NAMES } from '../i18n.js'
import { THEMES } from '../theme.js'
import { THEME_LABELS } from '../ThemeToggle.jsx'
import { Header, BackButton } from '../ui.jsx'
import { Icon, TRADE_ICON } from '../icons.jsx'
import Mascot from '../Mascot.jsx'

// Everything that is set once lives here, out of the way of Talk.
export default function Settings({ profile, theme, ai, onBack, onChangeTrade, onChangeLang, onConsent, onDemo }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <Header left={<BackButton onClick={onBack} />} title={<div className="text-base font-semibold">{S.settings.ml}<span className="block text-xs font-normal text-muted">{S.settings.en}</span></div>} />

      <div className="flex flex-col gap-6 px-4 py-5">
        <Group>
          <Row icon={TRADE_ICON[profile.trade]} label={S.yourWork} value={TRADE_NAMES[profile.trade]} onClick={onChangeTrade} />
          <Row icon="person" label={S.customerLang} value={LANG_NAMES[profile.lang]} onClick={onChangeLang} />
        </Group>

        <div>
          <Label s={S.theme} />
          <div role="radiogroup" aria-label={`${S.theme.ml} ${S.theme.en}`} className="grid grid-cols-3 gap-1 rounded-2xl bg-surface2 p-1">
            {THEMES.map((t) => {
              const on = theme[0] === t
              const l = THEME_LABELS[t]
              return (
                <button key={t} type="button" role="radio" aria-checked={on} onClick={() => theme[1](t)} className={`flex min-h-14 flex-col items-center justify-center rounded-xl leading-tight ${on ? 'bg-surface text-ink shadow-[0_1px_2px_rgb(0_0_0/0.12)] ring-1 ring-line' : 'text-muted'}`}>
                  <Icon name={l.icon} size={18} />
                  <span className="mt-0.5 text-sm font-semibold">{l.ml}</span>
                  <span className="text-xs">{l.en}</span>
                </button>
              )
            })}
          </div>
        </div>

        <Group>
          <button type="button" role="switch" aria-checked={Boolean(profile.consent)} onClick={() => onConsent(!profile.consent)} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left">
            <Icon name="thumbdown" size={20} className="shrink-0 text-muted" />
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block font-semibold">{S.saveCorrections.ml}</span>
              <span className="block text-sm text-muted">{S.saveCorrections.en} · {S.eitherWay.en}</span>
            </span>
            <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${profile.consent ? 'bg-primary' : 'bg-line'}`} aria-hidden="true">
              <span className={`absolute top-1 h-5 w-5 rounded-full bg-surface shadow transition-[left] ${profile.consent ? 'left-6' : 'left-1'}`} />
            </span>
          </button>
          <Row icon="play" label={S.demo} value={S.playDemo} onClick={onDemo} />
        </Group>

        {ai?.online && (
          <p className="flex items-center gap-2 px-1 text-sm text-muted" data-testid="ai-chip">
            <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
            {S.openModels.ml} · {S.openModels.en}: {S.on.en}{ai.fake ? ' (test mode)' : ''}
          </p>
        )}

        <div className="mt-4 flex flex-col items-center gap-1 text-center text-muted">
          <Mascot size={28} />
          <p className="text-sm font-semibold text-ink">{S.appName.ml} · {S.appName.en}</p>
          <p className="text-xs">{S.tagline.en}</p>
        </div>
      </div>
    </div>
  )
}

function Label({ s }) {
  return <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-muted">{s.ml} · {s.en}</p>
}

function Group({ children }) {
  return <div className="divide-y divide-rule overflow-hidden rounded-2xl border border-line bg-surface">{children}</div>
}

function Row({ icon, label, value, onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left active:bg-surface2">
      <Icon name={icon} size={20} className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 leading-snug">
        <span className="block text-xs text-muted">{label.ml} · {label.en}</span>
        <span className="block font-semibold">{value.ml}</span>
        <span className="block text-sm text-muted">{value.en}</span>
      </span>
      <Icon name="chevron" size={18} className="shrink-0 text-muted" />
    </button>
  )
}
