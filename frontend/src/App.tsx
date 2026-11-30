import { useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { useLang } from './lib/language'
import { loadPrefs } from './lib/prefs'
import Home from './screens/site/Home'
import { FamiliesPage, FaqPage, HowPage, NotFoundPage, ResultsPage, SafetyPage } from './screens/site/Pages'
import SiteLayout from './screens/site/SiteLayout'

const OLD = ['enroll', 'caregiver', 'phrases', 'proof', 'lab', 'debug', 'welcome']

export default function App() {
  const lang = useLang()
  const { search } = useLocation()
  useEffect(() => {
    void loadPrefs()
  }, [])
  return (
    <Routes key={lang}>
      <Route element={<SiteLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/how" element={<HowPage />} />
        <Route path="/safety" element={<SafetyPage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/families" element={<FamiliesPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route path="/app/*" element={<AppShell />} />
      {OLD.map((p) => (
        <Route key={p} path={`/${p}`} element={<Navigate to={`/app/${p}${search}`} replace />} />
      ))}
    </Routes>
  )
}
