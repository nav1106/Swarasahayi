import React, { useEffect, useState } from 'react'
import { THEMES, applyTheme, getPref, savePref } from './theme.js'
import { Icon } from './icons.jsx'

const LABELS = {
  auto: { ml: 'ഓട്ടോ', en: 'Auto', icon: 'auto' },
  light: { ml: 'പകൽ', en: 'Light', icon: 'sun' },
  dark: { ml: 'രാത്രി', en: 'Dark', icon: 'moon' },
  theme: { ml: 'തീം', en: 'Theme' },
}

export function useTheme() {
  const [pref, setPref] = useState(getPref)
  useEffect(() => {
    applyTheme(pref)
    if (pref !== 'auto') return undefined
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => applyTheme('auto')
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [pref])
  return [pref, (p) => { savePref(p); setPref(p) }]
}

// One small icon button, kept in a corner: people set the theme once, so it should not compete with the work.
// Each tap moves to the next mode: Auto (follows the phone) -> Light -> Dark -> Auto.
export default function ThemeToggle({ pref, onChange }) {
  const next = THEMES[(THEMES.indexOf(pref) + 1) % THEMES.length]
  const cur = LABELS[pref]
  return (
    <button
      type="button"
      onClick={() => onChange(next)}
      aria-label={`${LABELS.theme.ml} ${LABELS.theme.en}: ${cur.en}. ${LABELS[next].en}`}
      title={`${cur.ml} · ${cur.en}`}
      className="flex h-12 w-12 items-center justify-center rounded-full text-muted"
    >
      <Icon name={cur.icon} size={22} />
    </button>
  )
}
