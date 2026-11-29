import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { useLang } from './lib/language'
import { loadPrefs } from './lib/prefs'
import Site from './screens/Site'

const OLD = ['enroll', 'caregiver', 'phrases', 'proof', 'lab', 'debug', 'welcome']

export default function App() {
  const lang = useLang()
  const { pathname, search } = useLocation()
  useEffect(() => {
    void loadPrefs()
  }, [])
  return (
    <Routes key={lang}>
      <Route path="/" element={<Site />} />
      <Route path="/app/*" element={<AppShell />} />
      {OLD.map((p) => (
        <Route key={p} path={`/${p}`} element={<Navigate to={`/app/${p}${search}`} replace />} />
      ))}
      <Route path="*" element={<Navigate to={pathname.startsWith('/app') ? '/app' : '/'} replace />} />
    </Routes>
  )
}
