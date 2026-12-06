import { useEffect, useState } from 'react'
import { applyTheme, getPref, savePref } from './theme.js'

// Theme choice lives in Settings. It follows the phone by default ("auto").
export const THEME_LABELS = {
  auto: { ml: 'ഫോൺ പോലെ', en: 'Auto', icon: 'auto' },
  light: { ml: 'പകൽ', en: 'Light', icon: 'sun' },
  dark: { ml: 'രാത്രി', en: 'Dark', icon: 'moon' },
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
