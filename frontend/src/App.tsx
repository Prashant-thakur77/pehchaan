import { useEffect } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Bi } from './components/Bi'
import { Icon } from './components/Icon'
import { ServerBanner } from './components/ServerBanner'
import { both } from './i18n'
import { useLang } from './lib/language'
import { loadPrefs } from './lib/prefs'
import { ROUTES } from './routes'

const Home = ROUTES[0].Screen

export default function App() {
  const location = useLocation()
  const lang = useLang()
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
        <NavLink to="/" className="brand">
          <img src="/icon.svg" alt="" width={40} height={40} />
          <Bi k="appName" />
        </NavLink>
        <nav aria-label="Main" className="main-nav">
          <ul className="tabs">
            {ROUTES.filter((r) => r.nav === 'main').map((r) => (
              <li key={r.path}>
                <NavLink to={r.path} end={r.path === '/'}>
                  <Icon name={r.icon} size={26} />
                  <Bi k={r.label} />
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <ul className="tools">
          {ROUTES.filter((r) => r.nav === 'tool').map((r) => {
            const t = both(r.label)
            return (
              <li key={r.path}>
                <NavLink to={r.path} aria-label={`${t.hi} / ${t.en}`} title={`${t.hi} / ${t.en}`}>
                  <Icon name={r.icon} size={26} />
                </NavLink>
              </li>
            )
          })}
        </ul>
      </header>
      <ServerBanner />
      <Routes key={lang}>
        {ROUTES.map(({ path, Screen }) => (
          <Route key={path} path={path} element={<Screen />} />
        ))}
        <Route path="*" element={<Home />} />
      </Routes>
    </>
  )
}
