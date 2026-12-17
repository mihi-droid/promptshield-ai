import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, ArrowRight, BarChart3, BookOpen, FileSearch, Files, Fingerprint, GitBranch, History, Layers3, ListChecks, Moon, ScanLine, Shield, Sun } from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { Account } from './Account'
import { supabase } from './supabase'
import { Scanner } from './Scanner'
import { DetectionReference } from './DetectionReference'
import { UploadScanner } from './UploadScanner'
import './style.css'

const features = [
  { icon: FileSearch, title: 'Layered detection', description: 'Combine rule matches, language features, and classifier confidence to assess suspicious instructions.' },
  { icon: Fingerprint, title: 'Explainable risk', description: 'Trace each risk assessment back to the indicators that contributed to it and review suggested mitigations.' },
  { icon: Layers3, title: 'Document analysis', description: 'Inspect untrusted text for embedded instructions and surface the relevant passages for analyst review.' },
]

const categories = [
  'Instruction override', 'Indirect injection', 'Jailbreak attempts', 'System prompt extraction',
  'Sensitive information requests', 'Context manipulation', 'Encoded instructions', 'Tool-use manipulation',
]

const apiEnabled = import.meta.env.VITE_API_ENABLED !== 'false'

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '')
const healthTimeout = apiBaseUrl ? 60_000 : 5_000

const scanTools = [
  { id: 'scanner', label: 'Prompt scanner', summary: 'Analyze a single prompt', icon: ScanLine },
  { id: 'batch-scanner', label: 'Batch scanner', summary: 'Review multiple prompts', icon: ListChecks },
  { id: 'document-scanner', label: 'Document scanner', summary: 'Find suspicious passages', icon: Files },
]
const resources = [
  { id: 'evaluation', label: 'Evaluation', icon: BarChart3 },
  { id: 'threat-library', label: 'Threat library', icon: BookOpen },
  { id: 'methodology', label: 'Methodology', icon: Shield },
]

function App() {
  const [activeSection, setActiveSection] = useState(() => window.location.hash.slice(1))
  useEffect(() => {
    const updateSection = () => setActiveSection(window.location.hash.slice(1))
    window.addEventListener('hashchange', updateSection)
    return () => window.removeEventListener('hashchange', updateSection)
  }, [])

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
          <a className="brand" href="#top"><img src="/shield.svg" alt="" />PromptShield <span>AI</span></a>
          <div className="header-tools">
            <div className="api-status" data-status={health.startsWith('API online') ? 'online' : health.includes('Checking') ? 'checking' : 'offline'}>
              <span role="status"><Activity size={15} aria-hidden="true" /> {health}</span>
              {apiEnabled && <button className="theme" title="Recheck API" aria-label="Recheck API"
                disabled={health.startsWith('Checking')} onClick={() => void checkHealth(AbortSignal.timeout(healthTimeout))}>↻</button>}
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
              {apiEnabled && scanTools.map(({ id, label, icon: Icon }) => <a key={id} href={`#${id}`}
                aria-current={activeSection === id ? 'location' : undefined}><Icon size={17} aria-hidden="true" />{label}</a>)}
              {supabase && <a href="#account" aria-current={activeSection === 'account' ? 'location' : undefined}>
                <History size={17} aria-hidden="true" />{session ? 'Dashboard & history' : 'Sign in'}
              </a>}
            </div>}
            <div className="nav-group">
              <p>Reference</p>
              {resources.map(({ id, label, icon: Icon }) => <a key={id} href={`#${id}`}
                aria-current={activeSection === id ? 'location' : undefined}><Icon size={17} aria-hidden="true" />{label}</a>)}
            </div>
          </nav>
        </aside>
        <main id="main" className="workspace-main">
          <section className="workspace-intro" aria-labelledby="workspace-title">
            <h1 id="workspace-title">Prompt security<br /><span>workspace</span></h1>
            <p className="intro">Inspect prompts and documents for suspicious instructions, then review the evidence behind each risk score.</p>
            {apiEnabled && <div className="launch-grid">
              {scanTools.map(({ id, label, summary, icon: Icon }) => <a className="launch-card" key={id} href={`#${id}`}>
                <span className="feature-icon"><Icon size={20} aria-hidden="true" /></span>
                <strong>{label}</strong>
                <small>{summary}</small>
                <ArrowRight className="launch-arrow" size={17} aria-hidden="true" />
              </a>)}
            </div>}
          </section>

        {apiEnabled && <Scanner apiBaseUrl={apiBaseUrl} timeout={healthTimeout} userId={session?.user.id} accessToken={scanToken}
          onSave={() => setHistoryRevision(value => value + 1)} />}
        {apiEnabled && <>
          <UploadScanner mode="batch" apiBaseUrl={apiBaseUrl} timeout={healthTimeout} accessToken={scanToken} />
          <UploadScanner mode="document" apiBaseUrl={apiBaseUrl} timeout={healthTimeout} accessToken={scanToken} />
        </>}
        {supabase && <Account key={session?.user.id ?? "guest"} session={session} revision={historyRevision} />}

        <DetectionReference />

        <section className="wrap section" id="capabilities">
          <p className="eyebrow">CAPABILITIES</p>
          <h2>From input to evidence</h2>
          <div className="cards">
            {features.map(({ icon: Icon, title, description }) => <article className="card" key={title}>
              <span className="feature-icon"><Icon size={21}/></span>
              <h3>{title}</h3><p>{description}</p>
            </article>)}
          </div>
        </section>

        <section className="band" id="methodology">
          <div className="wrap section split">
            <div>
              <p className="eyebrow">SECURITY METHODOLOGY</p>
              <h2>Keep instructions and data separate</h2>
              <p className="section-copy">The scanner treats prompt text as untrusted data. Suspicious indicators support analyst review. Incident confirmation requires additional evidence.</p>
            </div>
            <ol className="steps">
              <li><strong>Normalize and isolate input</strong><span>Preserve the original content and establish clear boundaries around untrusted text.</span></li>
              <li><strong>Evaluate weighted signals</strong><span>Inspect rule matches and classifier confidence while accounting for correlated evidence.</span></li>
              <li><strong>Explain the result</strong><span>Show the matched indicators and mitigation options so an analyst can decide how to proceed.</span></li>
            </ol>
          </div>
        </section>

        <section className="wrap section split" id="coverage">
          <div><p className="eyebrow">THREAT COVERAGE</p><h2>Prompt injection patterns</h2></div>
          <ul className="tags">{categories.map(category => <li key={category}>{category}</li>)}</ul>
        </section>

        <section className="band">
          <div className="wrap section split">
            <div><p className="eyebrow"><GitBranch size={15}/> ENGINEERING</p><h2>Technology stack</h2></div>
            <div><p className="section-copy">React, TypeScript, Vite, and Tailwind CSS power the web interface. FastAPI serves the Python API. The scanner uses scikit-learn, and Supabase handles accounts and saved scan history.</p></div>
          </div>
        </section>
        </main>
      </div>
      <footer className="wrap footer">
        <a className="brand" href="#top"><img src="/shield.svg" alt="" />PromptShield <span>AI</span></a>
        <p>B.Tech Cyber Security final-year project</p>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
