import React from 'react'
import { Icon } from './icons.jsx'

// Malayalam label first, English a quieter second line.
export function Bi({ s, className = '', mlClass = '', enClass = '' }) {
  return (
    <span className={`block leading-snug ${className}`}>
      <span className={`block font-semibold ${mlClass}`}>{s.ml}</span>
      <span className={`block text-sm font-normal opacity-70 ${enClass}`}>{s.en}</span>
    </span>
  )
}

// Flat buttons with a quiet press. Targets are at least 56px tall.
export function BigButton({ s, onClick, tone = 'primary', disabled, className = '', icon, children, ...rest }) {
  const tones = {
    primary: 'btn btn-primary',
    soft: 'btn btn-soft',
    danger: 'btn bg-danger-bg text-danger border border-danger',
    ghost: 'text-link underline',
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`flex min-h-14 min-w-14 items-center gap-3 rounded-2xl px-4 py-2.5 text-left ${tones[tone]} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} size={24} className="shrink-0" />}
      <span className="min-w-0 flex-1">{s ? <Bi s={s} /> : children}</span>
    </button>
  )
}

export function IconButton({ icon, label, onClick, className = '', size = 26, ...rest }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`flex min-h-14 min-w-14 items-center justify-center rounded-full ${className}`}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  )
}

export function Banner({ banner, onRetry }) {
  if (!banner) return null
  const error = banner.kind === 'error'
  return (
    <div
      role="alert"
      className={`enter flex gap-3 rounded-2xl border p-3 ${error ? 'border-danger bg-danger-bg text-ink' : 'border-line bg-surface text-ink'}`}
    >
      <Icon name="alert" size={22} className={`mt-0.5 shrink-0 ${error ? 'text-danger' : 'text-link'}`} />
      <div className="flex-1">
        <Bi s={banner.s} />
        {banner.retry && onRetry && (
          <BigButton tone="soft" s={{ ml: 'വീണ്ടും ശ്രമിക്കൂ', en: 'Retry' }} onClick={onRetry} className="mt-3 w-full" />
        )}
      </div>
    </div>
  )
}

export function Header({ left, title, right }) {
  return (
    <header className="sticky top-0 z-10 bg-bg">
      <div className="kasavu" aria-hidden="true" />
      <div className="flex items-center justify-between gap-2 border-b border-rule px-2 py-1.5">
        <div className="flex min-w-12">{left}</div>
        <div className="min-w-0 flex-1 text-center leading-tight">{title}</div>
        <div className="flex min-w-12 justify-end">{right}</div>
      </div>
    </header>
  )
}

export function BackButton({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex h-12 w-12 items-center justify-center rounded-full text-ink active:bg-surface2" aria-label="തിരികെ Back">
      <Icon name="back" size={24} />
    </button>
  )
}

// Full-colour welcome: saffron block that ends in a soft wave into the page.
export function Hero({ children, className = '' }) {
  return (
    <div className={`hero relative ${className}`}>
      {children}
      <svg className="block h-10 w-full" viewBox="0 0 390 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 18C60 2 120 2 195 16S330 34 390 14V40H0Z" fill="var(--c-bg)" />
      </svg>
    </div>
  )
}
