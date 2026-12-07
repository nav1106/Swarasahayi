import React, { useEffect, useState } from 'react'
import { load, save } from './lib/storage.js'
import Welcome from './screens/Welcome.jsx'
import Home from './screens/Home.jsx'
import Talk from './screens/Talk.jsx'
import Learn from './screens/Learn.jsx'
import Settings from './screens/Settings.jsx'
import { useTheme } from './ThemeToggle.jsx'
import { initAi, useAi } from './lib/aiServer.js'

// The landing page (Home) opens every time, with two choices: Talk and Learn. First run goes through Welcome.
export default function App() {
  const [profile, setProfile] = useState(() => load('profile', null))
  const root = profile ? 'home' : 'welcome'
  const [screen, setScreen] = useState(root)
  const [options, setOptions] = useState({})
  const [welcomeStep, setWelcomeStep] = useState(0)
  const theme = useTheme()
  const ai = useAi() // re-renders screens when the optional AI server comes up or drops
  useEffect(() => { initAi() }, [])

  // Every screen change is a browser-history entry, so the phone's Back button steps back inside the app.
  const go = (next, opts = {}, replace = false) => {
    const state = { screen: next, options: opts }
    if (replace) window.history.replaceState(state, '')
    else window.history.pushState(state, '')
    setOptions(opts)
    setScreen(next)
  }
  const back = () => window.history.back()
  useEffect(() => {
    window.history.replaceState({ screen: root, options: {} }, '')
    const onPop = (e) => {
      const st = e.state
      setOptions(st?.options || {})
      setScreen(st?.screen || (load('profile', null) ? 'home' : 'welcome'))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const saveProfile = (p) => { save('profile', p); setProfile(p) }
  const finishWelcome = (p) => {
    const first = !profile
    saveProfile(p)
    // First run lands on the landing page; a change made from Settings goes back to Settings.
    if (first) go('home', {}, true)
    else back()
  }
  const openWelcome = (step) => { setWelcomeStep(step); go('welcome') }

  return (
    <main className="mx-auto min-h-dvh max-w-xl bg-bg">
      {screen === 'welcome' && (
        <Welcome profile={profile} startStep={welcomeStep} onDone={finishWelcome} onCancel={back} />
      )}
      {screen === 'home' && profile && (
        <Home profile={profile} onTalk={() => go('talk')} onLearn={() => go('learn')} onSettings={() => go('settings')} />
      )}
      {screen === 'talk' && profile && (
        <Talk key={options.demo ? 'demo' : 'talk'} profile={profile} options={options} onBack={back} onSettings={() => go('settings')} />
      )}
      {screen === 'learn' && profile && <Learn profile={profile} onBack={back} />}
      {screen === 'settings' && profile && (
        <Settings
          profile={profile}
          theme={theme}
          ai={ai}
          onBack={back}
          onChangeTrade={() => openWelcome(2)}
          onChangeLang={() => openWelcome(3)}
          onConsent={(consent) => saveProfile({ ...profile, consent })}
          onDemo={() => go('talk', { demo: true })}
        />
      )}
    </main>
  )
}
