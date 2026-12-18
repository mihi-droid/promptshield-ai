import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, BarChart3, BookOpen, Files, History, ListChecks, Moon, RefreshCw, ScanLine, Shield, Sun } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { Scanner } from './Scanner'
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import './style.css'

const Account = lazy(() => import('./Account').then(module => ({ default: module.Account })))
const DetectionReference = lazy(() => import('./DetectionReference').then(module => ({ default: module.DetectionReference })))
const UploadScanner = lazy(() => import('./UploadScanner').then(module => ({ default: module.UploadScanner })))

const apiEnabled = import.meta.env.VITE_API_ENABLED !== 'false'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const healthTimeout = apiBaseUrl ? 60_000 : 5_000

const scanTools = [
  { path: '/scan', label: 'Prompt scanner', icon: ScanLine },
  { path: '/batch', label: 'Batch scanner', icon: ListChecks },
  { path: '/documents', label: 'Document scanner', icon: Files },
]
const resources = [
  { path: '/evaluation', label: 'Evaluation', icon: BarChart3 },
  { path: '/threats', label: 'Threat library', icon: BookOpen },
  { path: '/methodology', label: 'Methodology', icon: Shield },
]

const legacyRoutes: Record<string, string> = {
  '#scanner': '/scan', '#batch-scanner': '/batch', '#document-scanner': '/documents',
  '#account': '/history', '#evaluation': '/evaluation', '#threat-library': '/threats',
  '#methodology': '/methodology', '#coverage': '/methodology', '#capabilities': '/methodology',
}
const routes = new Set([...scanTools, ...resources].map(item => item.path).concat('/history'))
const readRoute = () => legacyRoutes[location.hash] ??
  (routes.has(location.pathname) ? location.pathname : apiEnabled ? '/scan' : '/evaluation')

function App() {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    function updateRoute() {
      const path = readRoute()
      if (legacyRoutes[location.hash]) history.replaceState(null, '', path + location.search)
      setRoute(path)
    }
    updateRoute()
    window.addEventListener('popstate', updateRoute)
    window.addEventListener('hashchange', updateRoute)
    return () => {
      window.removeEventListener('popstate', updateRoute)
      window.removeEventListener('hashchange', updateRoute)
    }
  }, [])
  useEffect(() => {
    document.title = ([...scanTools, ...resources].find(item => item.path === route)?.label ?? 'Dashboard & history') + ' | PromptShield AI'
  }, [route])

  function follow(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    const path = event.currentTarget.pathname
    if (location.pathname !== path) history.pushState(null, '', path)
    setRoute(path)
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: 'instant' })
      document.getElementById('main')?.focus({ preventScroll: true })
    })
  }

  const [accountLimits, setAccountLimits] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [historyRevision, setHistoryRevision] = useState(0)
  useEffect(() => {
    const listener = supabase?.auth.onAuthStateChange((_event, value) => setSession(value))
    return () => listener?.data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!apiEnabled || !session?.user.id) return
    const controller = new AbortController()
    void fetch(apiBaseUrl + '/api/v1/capabilities', {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(healthTimeout)]), cache: 'no-store',
    }).then(async response => {
      if (response.ok && !controller.signal.aborted) {
        const capabilities: { account_rate_limits?: boolean } = await response.json()
        if (!controller.signal.aborted) setAccountLimits(capabilities.account_rate_limits === true)
      }
    }).catch(() => {})
    return () => controller.abort()
  }, [session?.user.id])

  const scanToken = accountLimits ? session?.access_token : undefined
  const [theme, setTheme] = useState(() => localStorage.getItem('promptshield-theme') === 'light' ? 'light' : 'dark')
  const [health, setHealth] = useState(apiEnabled ? 'Checking API…' : 'API not deployed')
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('promptshield-theme', theme)
  }, [theme])

  async function checkHealth(signal: AbortSignal) {
    setHealth('Checking API…')
    try {
      const response = await fetch(apiBaseUrl + '/health', { signal, cache: 'no-store' })
      if (!response.ok) throw new Error('Health request failed')
      const result: unknown = await response.json()
      if (typeof result !== 'object' || result === null || !('status' in result) ||
          result.status !== 'ok' || !('service' in result) || result.service !== 'promptshield-api' ||
          !('version' in result) || typeof result.version !== 'string') {
        throw new Error('Invalid health response')
      }
      setHealth('API online · v' + result.version)
    } catch {
      setHealth('API unavailable')
    }
  }

  useEffect(() => {
    if (apiEnabled) void checkHealth(AbortSignal.timeout(healthTimeout))
  }, [])

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar" id="top">
        <div className="wrap nav workspace-header">
          <a className="brand" href={apiEnabled ? "/scan" : "/evaluation"} onClick={follow}><Shield size={23} aria-hidden="true" />PromptShield AI</a>
          <div className="header-tools">
            <div className="api-status" data-status={health.startsWith('API online') ? 'online' : health.includes('Checking') ? 'checking' : 'offline'}>
              <span role="status"><Activity size={15} aria-hidden="true" /> {health}</span>
              {apiEnabled && <button className="theme" title="Recheck API" aria-label="Recheck API"
                disabled={health.startsWith('Checking')} onClick={() => void checkHealth(AbortSignal.timeout(healthTimeout))}><RefreshCw size={15} aria-hidden="true" /></button>}
            </div>
            <button className="theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </div>
      </header>
      <div className="wrap workspace">
        <aside className="workspace-sidebar">
          <nav className="workspace-nav" aria-label="Main navigation">
            {(apiEnabled || supabase) && <div className="nav-group">
              <p>Workspace</p>
              {apiEnabled && scanTools.map(({ path, label, icon: Icon }) => <a key={path} href={path} onClick={follow}
                aria-current={route === path ? 'page' : undefined}><Icon size={17} aria-hidden="true" />{label}</a>)}
              {supabase && <a href="/history" onClick={follow} aria-current={route === '/history' ? 'page' : undefined}>
                <History size={17} aria-hidden="true" />{session ? 'Dashboard & history' : 'Sign in'}
              </a>}
            </div>}
            <div className="nav-group">
              <p>Reference</p>
              {resources.map(({ path, label, icon: Icon }) => <a key={path} href={path} onClick={follow}
                aria-current={route === path ? 'page' : undefined}><Icon size={17} aria-hidden="true" />{label}</a>)}
            </div>
          </nav>
        </aside>
        <main id="main" className="workspace-main" tabIndex={-1}>
          {apiEnabled && <div className="route-content" hidden={route !== '/scan'}>
            <Scanner apiBaseUrl={apiBaseUrl} timeout={healthTimeout} userId={session?.user.id} accessToken={scanToken}
              onSave={() => setHistoryRevision(value => value + 1)} />
          </div>}
          <Suspense fallback={<p className="section" role="status">Loading workspace…</p>}>
          {apiEnabled && route === '/batch' && <UploadScanner key="batch" mode="batch" apiBaseUrl={apiBaseUrl} timeout={healthTimeout} accessToken={scanToken} />}
          {apiEnabled && route === '/documents' && <UploadScanner key="document" mode="document" apiBaseUrl={apiBaseUrl} timeout={healthTimeout} accessToken={scanToken} />}
          {route === '/history' && (supabase
            ? <Account key={session?.user.id ?? 'guest'} session={session} revision={historyRevision} />
            : <section className="section"><h1>Dashboard & history</h1><p>Scan history is unavailable in this environment.</p></section>)}
          {(route === '/evaluation' || route === '/threats') && <DetectionReference view={route} />}
          </Suspense>
          {route === '/methodology' && (
        <section className="band" id="methodology">
          <div className="wrap section split">
            <div>
              <h1>Methodology</h1>
              <p className="section-copy">The scanner treats prompt text as untrusted data. Suspicious indicators support analyst review. Incident confirmation requires additional evidence.</p>
            </div>
            <ol className="steps">
              <li><strong>Normalize and isolate input</strong><span>Preserve the original content and establish clear boundaries around untrusted text.</span></li>
              <li><strong>Evaluate weighted signals</strong><span>Inspect rule matches and classifier confidence while accounting for correlated evidence.</span></li>
              <li><strong>Explain the result</strong><span>Show the matched indicators and mitigation options so an analyst can decide how to proceed.</span></li>
            </ol>
          </div>
        </section>

          )}
        </main>
      </div>
      <footer className="wrap footer">
        <a className="brand" href={apiEnabled ? "/scan" : "/evaluation"} onClick={follow}><Shield size={23} aria-hidden="true" />PromptShield AI</a>
        <p>B.Tech Cyber Security final-year project</p>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
