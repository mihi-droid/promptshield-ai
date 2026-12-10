import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, ArrowDown, ArrowRight, Braces, FileSearch, Fingerprint, GitBranch, Layers3, Moon, Shield, Sun, Terminal, Workflow } from 'lucide-react'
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

function App() {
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
        <div className="wrap nav">
          <a className="brand" href="#top"><img src="/shield.svg" alt="" />PromptShield <span>AI</span></a>
          <nav aria-label="Main navigation">
            <a href="#evaluation">Evaluation</a><a href="#threat-library">Threat library</a>{apiEnabled && <><a href="#batch-scanner">Batch</a><a href="#document-scanner">Documents</a></>}<a href="#methodology">Methodology</a><a href="#coverage">Threat coverage</a>{supabase && <a href="#account">{session ? "History" : "Sign in"}</a>}
          </nav>
          <button className="theme" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>
      <main id="main">
        <section className="hero">
          <div className="wrap hero-layout">
            <div>
              <p className="eyebrow"><Shield size={15} /> LLM SECURITY PLATFORM</p>
              <h1>Secure Intelligence.<br/><span>Defend Every Prompt.</span></h1>
              <p className="intro">PromptShield AI is designed to help analysts detect prompt injection, understand what triggered each finding, and review untrusted input before it reaches a language model.</p>
              <div className="actions">
                <a className="button primary" href={apiEnabled ? "#scanner" : "#capabilities"}>{apiEnabled ? "Open scanner" : "Explore capabilities"} <ArrowRight size={17}/></a>
                <a className="button secondary" href="#methodology">How it works <ArrowDown size={16}/></a>
              </div>
            </div>
            <figure className="pipeline" aria-label="Detection pipeline">
              <figcaption><Terminal size={16}/> Detection pipeline {!apiEnabled && <span>PLANNED</span>}</figcaption>
              <div className="pipeline-body">
                <div className="pipeline-node"><Braces size={19}/><div><strong>Untrusted input</strong><small>Prompt text</small></div></div>
                <div className="connector" />
                <div className="pipeline-node focus"><Workflow size={19}/><div><strong>Detection engine</strong><small>Pattern matching · NLP · ML</small></div></div>
                <div className="connector" />
                <div className="pipeline-node"><Shield size={19}/><div><strong>Analyst review</strong><small>Risk assessment · Evidence · Mitigation</small></div></div>
              </div>
              <div className="pipeline-footer">
                <span role="status"><Activity size={15}/> {health}</span>
                {apiEnabled && <button onClick={() => void checkHealth(AbortSignal.timeout(healthTimeout))}>Recheck</button>}
              </div>
            </figure>
          </div>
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
          <div><p className="eyebrow">PLANNED THREAT COVERAGE</p><h2>Prompt injection patterns</h2></div>
          <ul className="tags">{categories.map(category => <li key={category}>{category}</li>)}</ul>
        </section>

        <section className="band">
          <div className="wrap section split">
            <div><p className="eyebrow"><GitBranch size={15}/> ENGINEERING</p><h2>Technology stack</h2></div>
            <div><p className="section-copy">React, TypeScript, Vite, and Tailwind CSS power the web interface. FastAPI serves the Python API. The planned detection and data layers use scikit-learn and Firebase.</p></div>
          </div>
        </section>
      </main>
      <footer className="wrap footer">
        <a className="brand" href="#top"><img src="/shield.svg" alt="" />PromptShield <span>AI</span></a>
        <p>B.Tech Cyber Security final-year project</p>
      </footer>
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
