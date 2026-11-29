import { useEffect } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Bi } from './components/Bi'
import { ServerBanner } from './components/ServerBanner'
import { loadPrefs } from './lib/prefs'
import { ROUTES } from './routes'

const Home = ROUTES[0].Screen

export default function App() {
  const location = useLocation()
  useEffect(() => {
    void loadPrefs()
  }, [])
  // on a phone the tabs scroll sideways: keep the current one in view
  useEffect(() => {
    document.querySelector('.tabs a.active')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [location.pathname])
  return (
    <>
      <header className="topbar">
        <NavLink to="/" className="brand" aria-label="Pehchaan">
          <img src="/icon.svg" alt="" width={36} height={36} />
          <Bi k="appName" />
        </NavLink>
        <nav aria-label="Main">
          <ul className="tabs">
            {ROUTES.filter((r) => r.inNav).map((r) => (
              <li key={r.path}>
                <NavLink to={r.path} end={r.path === '/'}>
                  <Bi k={r.label} />
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <ServerBanner />
      <Routes>
        {ROUTES.map(({ path, Screen }) => (
          <Route key={path} path={path} element={<Screen />} />
        ))}
        <Route path="*" element={<Home />} />
      </Routes>
    </>
  )
}
