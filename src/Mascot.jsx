import React from 'react'

// The Swarasahayi mark: a lamp flame with no face. It also shows what the app is doing:
// idle (still) | listening (breathes) | thinking (flickers) | speaking (sways) | happy (lifts once) | oops (dims)
// On the saffron hero the flame is drawn in the hero's text colour, with a saffron core.
const ON_PRIMARY = { '--c-flame': 'var(--c-on-primary)', '--c-flame-core': 'var(--c-primary)', '--c-gold': 'var(--c-on-primary)' }

export default function Mascot({ mood = 'idle', size = 96, className = '', onPrimary = false }) {
  return (
    <svg
      style={onPrimary ? ON_PRIMARY : undefined}
      className={`mascot ${className}`}
      data-mood={mood}
      width={size * 0.8}
      height={size}
      viewBox="0 0 64 80"
      aria-hidden="true"
      focusable="false"
    >
      <g className="flame">
        <path d="M32 4C40 18 52 30 52 48a20 20 0 0 1-40 0C12 30 24 18 32 4Z" fill="var(--c-flame)" />
        <path d="M32 32c4.5 6.5 9 11.5 9 17.5a9 9 0 0 1-18 0c0-6 4.5-11 9-17.5Z" fill="var(--c-flame-core)" />
      </g>
      <path d="M20 74h24" stroke="var(--c-gold)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}
