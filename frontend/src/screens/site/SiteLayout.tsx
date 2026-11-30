import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Icon } from '../../components/Icon'
import { Kolam } from '../../components/Kolam'
import { Lamp } from '../../components/Lamp'
import type { SiteKey } from '../../i18n'
import { chooseLang } from '../../lib/language'
import { useSiteTheme } from '../../lib/theme'
import '../../styles/site.css'
import { isEn, plain, REPO, S, useReveal } from './ui'

const PAGES: { to: string; k: SiteKey }[] = [
  { to: '/how', k: 'navHow' },
  { to: '/safety', k: 'navSafety' },
  { to: '/results', k: 'navResults' },
  { to: '/families', k: 'navFamilies' },
  { to: '/faq', k: 'navFaq' },
]

/** The frame every website page shares: header, menu, footer, day/night look. */
export default function SiteLayout() {
  const [theme, toggleTheme] = useSiteTheme()
  const { pathname } = useLocation()
  const [menu, setMenu] = useState(false)
  const [sticky, setSticky] = useState(false)
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  const en = isEn()
  useReveal(pathname)

  // a new page starts at the top, with focus on its content (not on the first time in)
  useEffect(() => {
    setMenu(false)
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname])

  // a call to action follows on phones once the hero has scrolled away
  useEffect(() => {
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      const up = y < last - 2
      const down = y > last + 2
      last = y
      if (down) {
        setSticky(false)
        return
      }
      if (!up) return
      const other = Array.from(document.querySelectorAll('.site-cta, .end-cta, .site-foot')).some((el) => {
        const r = el.getBoundingClientRect()
        return r.top < window.innerHeight && r.bottom > 0
      })
      setSticky(window.scrollY > 640 && !other)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // the open menu holds focus and Esc closes it; the page behind stays still
  const sheet = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!menu) return
    const prev = document.activeElement as HTMLElement | null
    document.body.style.overflow = 'hidden'
    sheet.current?.querySelector<HTMLElement>('a, button')?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false)
      if (e.key !== 'Tab' || !sheet.current) return
      const items = Array.from(sheet.current.querySelectorAll<HTMLElement>('a, button'))
      const a = items[0]
      const z = items[items.length - 1]
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault()
        z.focus()
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault()
        a.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = ''
      window.removeEventListener('keydown', onKey)
      prev?.focus()
    }
  }, [menu])

  const themeLabel = plain(theme === 'day' ? 'themeToNight' : 'themeToDay')
  const themeBtn = (
    <button className="icon-btn theme-btn" onClick={toggleTheme} aria-label={themeLabel} title={themeLabel}>
      <Icon name={theme === 'day' ? 'moon' : 'sun'} size={22} />
    </button>
  )
  const langBtn = (
    <button className="lang-btn" onClick={() => chooseLang(en ? 'hi' : 'en')} lang={en ? 'hi' : 'en'}>
      {en ? 'हिन्दी' : 'English'}
    </button>
  )

  return (
    <div className="site" data-theme={theme}>
      <a className="skip-link" href="#content"><S k="skip" /></a>
      <header className="site-head">
        <div className="site-wrap head-row">
          <Link to="/" className="site-logo" aria-label={en ? 'Pehchaan, home' : 'पहचान, होम'}>
            <Kolam m={3} n={2} cell={20} stroke={3} dot={2.4} className="logo-mark" />
            <span lang={en ? 'en' : 'hi'}>{en ? 'Pehchaan' : 'पहचान'}</span>
          </Link>
          <nav aria-label="Site" className="head-nav">
            {PAGES.map((p) => (
              <NavLink key={p.to} to={p.to}><S k={p.k} /></NavLink>
            ))}
          </nav>
          <div className="head-tools">
            {themeBtn}
            {langBtn}
            <Link className="btn primary head-cta" to="/app"><S k="ctaOpen" /></Link>
            <button className="icon-btn menu-btn" aria-expanded={menu} aria-controls="site-menu" onClick={() => setMenu(!menu)}
              aria-label={plain(menu ? 'menuClose' : 'menuOpen')}>
              <Icon name={menu ? 'x' : 'menu'} size={26} />
            </button>
          </div>
        </div>
      </header>

      {menu && (
        <div className="menu-sheet" id="site-menu" ref={sheet} role="dialog" aria-modal="true" aria-label={plain('menuOpen')}>
          <nav aria-label="Menu">
            <NavLink to="/" end><span className="menu-num" aria-hidden>01</span><S k="navHome" /></NavLink>
            {PAGES.map((p, i) => (
              <NavLink key={p.to} to={p.to}><span className="menu-num" aria-hidden>{`0${i + 2}`}</span><S k={p.k} /></NavLink>
            ))}
          </nav>
          <Kolam m={7} n={1} cell={36} stroke={3} dot={3} className="menu-band" />
          <div className="menu-tools">
            {themeBtn}
            {langBtn}
            <button className="icon-btn" onClick={() => setMenu(false)} aria-label={plain('menuClose')}><Icon name="x" size={24} /></button>
          </div>
          <Link className="btn xl primary" to="/app"><Icon name="play" size={22} /> <S k="ctaOpen" /></Link>
        </div>
      )}

      <main id="content" ref={main} tabIndex={-1} className="site-main" key={pathname}>
        <Outlet />
      </main>

      <footer className="site-foot">
        <div className="site-wrap">
          <Kolam m={11} n={1} cell={44} stroke={3} dot={3} className="foot-band" />
          <div className="foot-grid">
            <div className="foot-lead">
              <Lamp lit size={84} />
              <p className="foot-line"><S k="footLine" /></p>
              <p className="note foot-note"><S k="footNote" /></p>
            </div>
            <nav aria-label="Footer" className="foot-cols">
              <div>
                <h2 className="foot-h"><S k="footSite" /></h2>
                {PAGES.map((p) => <Link key={p.to} to={p.to}><S k={p.k} /></Link>)}
              </div>
              <div>
                <h2 className="foot-h"><S k="footAppT" /></h2>
                <Link to="/app"><S k="ctaOpen" /></Link>
                <Link to="/app/caregiver"><S k="cgTitle" /></Link>
                <Link to="/app/proof"><S k="footProof" /></Link>
                <a href={REPO}>GitHub</a>
              </div>
            </nav>
          </div>
          <div className="foot-mark reveal" aria-hidden>
            <p className="foot-word">पहचान</p>
            <Kolam m={13} n={1} cell={44} stroke={3} dot={3} className="foot-band2" />
          </div>
          <div className="foot-bottom">
            <span>© 2026 {en ? 'Pehchaan' : 'पहचान · Pehchaan'}</span>
            <span><S k="footTheme" /></span>
          </div>
        </div>
      </footer>

      {sticky && !pathname.startsWith('/app') && (
        <div className="sticky-cta">
          <Link className="btn primary" to="/app"><Icon name="play" size={22} /> <S k="ctaOpen" /></Link>
        </div>
      )}
    </div>
  )
}
