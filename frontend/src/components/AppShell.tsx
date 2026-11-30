import { useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { api } from '../api'
import { both } from '../i18n'
import { readProof, pct, type ProofData } from '../lib/proof'
import { useStage, useWide } from '../lib/stage'
import { ROUTES } from '../routes'
import { Bi } from './Bi'
import { DemoTour } from './DemoTour'
import { EnginePanel } from './EnginePanel'
import { Icon } from './Icon'
import { ServerBanner } from './ServerBanner'
import { Celebrate } from './Celebrate'

/** The app. On a phone it fills the screen; on a wide screen it sits in a phone frame between the story
 * column (what Pehchaan is, real results, demo samples) and the engine column (how each match was made). */
export function AppShell() {
  const wide = useWide()
  const { pathname } = useLocation()
  useEffect(() => {
    document.querySelector('.screen')?.scrollTo?.(0, 0)
  }, [pathname])
  const app = (
    <div className="app">
      <ServerBanner />
      <Celebrate />
      <div className="screen">
        <Routes>
          {ROUTES.map(({ path, Screen }) => (
            <Route key={path} path={path === '/app' ? '/' : path.replace('/app/', '')} element={<Screen />} />
          ))}
        </Routes>
      </div>
      {!pathname.endsWith('/welcome') && <nav className="tabbar main-nav" aria-label="Main">
        <ul className="tabs">
          {ROUTES.filter((r) => r.nav === 'main').map((r) => {
            const t = both(r.label)
            return (
              <li key={r.path}>
                <NavLink to={r.path} end={r.path === '/app'} aria-label={`${t.hi} / ${t.en}`}>
                  <span className="ic"><Icon name={r.icon} size={24} /></span>
                  <span className="tl">{t.hi}</span>
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>}
    </div>
  )
  if (!wide) return app
  return (
    <div className="stage">
      <StoryColumn />
      <div className="device"><div className="phone">{app}</div></div>
      <EngineColumn />
    </div>
  )
}

function StoryColumn() {
  const stage = useStage()
  const [proof, setProof] = useState<ProofData | null>(null)
  useEffect(() => {
    api.proof().then((r) => setProof(readProof(r))).catch(() => setProof(null))
  }, [])
  const c = proof?.corpus
  return (
    <aside className="story" aria-label="Pehchaan">
      <Link to="/" className="logo">
        <img src="/icon.svg" alt="" width={64} height={64} />
        <span className="wordmark"><Bi k="appName" /></span>
      </Link>
      <p className="lead"><Bi k="storyLead" /></p>
      {stage.playDemo && <DemoTour onPlay={stage.playDemo} busy={stage.demoBusy} phase={stage.phase} />}
      {c && (
        <div className="stats">
          <div><b>{pct(c.assistant)}</b><span><Bi k="prTileAssistant" /></span></div>
          <div><b className="accent">{pct(c.understood)}</b><span><Bi k="prTileUs" /></span></div>
        </div>
      )}
      <p className="foot">
        <Link to="/app/lab"><Bi k="navLab" /></Link> · <Link to="/app/debug"><Bi k="navDebug" /></Link> · <Link to="/"><Bi k="storySite" /></Link>
      </p>
    </aside>
  )
}

function EngineColumn() {
  const stage = useStage()
  return (
    <aside className="engine-col">
      <EnginePanel match={stage.match} config={stage.config} onAsr={stage.onAsr} />
    </aside>
  )
}
