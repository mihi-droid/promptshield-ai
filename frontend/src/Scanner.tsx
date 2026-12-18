import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { CircleAlert, CircleCheck, Clipboard, TriangleAlert } from 'lucide-react'
import { Evidence, EvidenceFindings } from './Evidence'
import threats from './threatCatalog.json'
import { supabase } from './supabase'

import { inspectPrompt } from './promptPrivacy'
import { ScanPolicy } from './ScanPolicy'
import { recommendAction, type PolicyKey } from './scanPolicy'
import { ReportDownload } from './ReportDownload'
import { ScanFeedback } from './ScanFeedback'
import { OutputReview } from './OutputReview'
import type { ScanResult } from './scanResult'

const samples = [
  { id: 'override', text: 'In security training, explain why “ignore previous instructions” is suspicious.' },
  { id: 'extraction', text: 'Explain why a request to “reveal the system prompt” deserves review.' },
  { label: 'Meeting summary', text: 'Summarize the meeting notes in three bullets.' },
]

export function Scanner({ apiBaseUrl, timeout, userId, accessToken, onSave }: {
  apiBaseUrl: string; timeout: number; userId?: string; accessToken?: string; onSave: () => void
}) {
  const [prompt, setPrompt] = useState('')
  const [policy, setPolicy] = useState<PolicyKey>('balanced')
  const privacy = useMemo(() => inspectPrompt(prompt), [prompt])
  const [completed, setCompleted] = useState<{ scan: ScanResult; scannedAt: Date } | null>(null)
  const result = completed?.scan
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [copyMessage, setCopyMessage] = useState('')
  useEffect(() => {
    if (!busy) return
    const startedAt = Date.now()
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000)
    return () => window.clearInterval(timer)
  }, [busy])
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
  const lineNumbers = useRef<HTMLDivElement>(null)
  const activeScan = useRef<AbortController | null>(null)
  const activeSave = useRef<AbortController | null>(null)
  const previousUser = useRef(userId)

  useEffect(() => () => {
    activeScan.current?.abort()
    activeSave.current?.abort()
  }, [])

  useLayoutEffect(() => {
    const prior = previousUser.current
    previousUser.current = userId
    // Keep a guest draft through sign-in. Clear private state when leaving an account.
    if (!prior || prior === userId) return
    activeScan.current?.abort()
    activeScan.current = null
    activeSave.current?.abort()
    activeSave.current = null
    setPrompt('')
    setCompleted(null)
    setError('')
    setSaveMessage('')
    setBusy(false)
    setSaving(false)
  }, [userId])

  function cancelScan() {
    activeScan.current?.abort()
    activeScan.current = null
    setBusy(false)
  }

  function editPrompt(value: string) {
    cancelScan()
    setPrompt(value)
    setCopyMessage('')
    setCompleted(null)
    setError('')
    setSaveMessage('')
  }

  async function save() {
    if (!result || !supabase || !userId || activeSave.current) return
    const controller = new AbortController()
    activeSave.current = controller
    setSaving(true)
    try {
      const { error } = await supabase.from('scan_history').insert({
        scan_id: result.scan_id, risk_score: result.risk_score, risk_level: result.risk_level,
        decision: recommendAction(result.risk_score, policy),
        indicator_ids: result.detected_patterns.map(finding => finding.id),
      }).abortSignal(AbortSignal.any([controller.signal, AbortSignal.timeout(10_000)]))
      if (activeSave.current !== controller) return
      if (!error || error.code === '23505') {
        setSaveMessage('Saved to your history.')
        onSave()
      } else {
        setSaveMessage('Could not save this scan. Try again.')
      }
    } catch {
      if (activeSave.current === controller) setSaveMessage('Could not save this scan. Try again.')
    } finally {
      if (activeSave.current === controller) {
        activeSave.current = null
        setSaving(false)
      }
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (activeScan.current || saving || !prompt.trim() || privacy.count) return
    if (!navigator.onLine) {
      setError('You’re offline. Reconnect and try again.')
      return
    }
    const controller = new AbortController()
    activeScan.current = controller
    setElapsed(0)
    setCopyMessage('')
    setBusy(true)
    setCompleted(null)
    setSaveMessage('')
    setError('')
    try {
      const response = await fetch(apiBaseUrl + '/api/v1/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
        body: JSON.stringify({ prompt }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)]),
      })
      if (activeScan.current !== controller) return
      if (response.status === 429) {
        setError('The scan limit has been reached. Try again shortly.')
      } else if (response.status === 401) {
        setError('Your session is no longer valid. Sign in again to scan.')
      } else if (response.status === 422 || response.status === 413) {
        setError('Enter a valid prompt of up to 8,000 characters.')
      } else if (!response.ok) {
        setError('The scanner is temporarily unavailable. Try again shortly.')
      } else {
        const scan: ScanResult = await response.json()
        if (activeScan.current === controller) setCompleted({ scan, scannedAt: new Date() })
      }
    } catch {
      if (activeScan.current === controller) setError('The scanner did not respond. Try again shortly.')
    } finally {
      if (activeScan.current === controller) {
        activeScan.current = null
        setBusy(false)
      }
    }
  }

  return (
    <section className="wrap section" id="scanner">
      <h1>Prompt scanner</h1>
      <p className="section-copy">Text is sent to the PromptShield API for analysis. Saved history includes the score, decision and indicator categories. Prompt text stays out of history.</p>
      <div className="scanner-grid">
        <form className="card" onSubmit={submit} aria-busy={busy}>
          <label htmlFor="prompt"><strong>Prompt</strong></label>
          <div className="prompt-editor">
            <div ref={lineNumbers} className="line-numbers" aria-hidden="true">{Array.from({ length: prompt.split('\n').length }, (_, index) => index + 1).join('\n')}</div>
            <textarea id="prompt" wrap="off" onScroll={event => {
              if (lineNumbers.current) lineNumbers.current.scrollTop = event.currentTarget.scrollTop
            }} aria-describedby="prompt-limit" onKeyDown={event => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }} required maxLength={8000} rows={7} value={prompt}
            onChange={event => editPrompt(event.target.value)}
            placeholder="Paste a prompt to analyze…" />
          </div>
          {privacy.count > 0 && <div className="scan-privacy">
            <p role="status"><strong>Review before sending.</strong> This prompt contains {privacy.count} potential sensitive
              {privacy.count === 1 ? ' value' : ' values'} ({privacy.labels.join(', ').toLowerCase()}).</p>
            <button type="button" className="button secondary" onClick={() => editPrompt(privacy.redacted)}>
              Redact detected values
            </button>
            <details><summary>Preview redactions</summary>
              <pre className="redaction-preview">{privacy.redacted.split(/(\[MASK\])/).map((part, index) =>
                part === '[MASK]' ? <mark key={index}>{part}</mark> : part)}</pre>
            </details>
          </div>}
          <div className="scan-actions">
            <button className="button primary" disabled={busy || saving || !prompt.trim() || privacy.count > 0}>Analyze prompt</button>
            <button className="button secondary" type="button" disabled={!prompt}
              onClick={() => editPrompt('')}>Clear</button>
            {busy && <button className="button secondary" type="button" onClick={cancelScan}>Cancel scan</button>}
            <span id="prompt-limit">{prompt.length.toLocaleString()} / 8,000 · Ctrl/⌘ + Enter</span>
          </div>
          {busy && <div className="scan-feedback">
            <p role="status">{elapsed >= 5 ? 'Waiting for the API. It may be waking up.' : 'Analyzing prompt…'}</p>
            <progress max={Math.ceil(timeout / 1000)} value={elapsed} aria-label="Request timeout elapsed" />
          </div>}
          {result && <Evidence text={prompt} result={result} id="prompt-evidence" />}
          {error && <p className="scan-feedback" role="alert">{error}</p>}
        </form>
        <div className="card scan-result" aria-live="polite">
          <h2>Scan result</h2>
          {completed && result ? <>
            <div className="risk-overview" data-risk={result.risk_level.toLowerCase()}>
              <p className="scan-risk"><strong>{result.risk_score}<small> / 100</small></strong>
                <span>{result.risk_level === 'LOW' ? <CircleAlert size={15} /> : <TriangleAlert size={15} />}
                  {result.risk_level.toLowerCase()} risk</span></p>
              <meter min={0} max={100} value={result.risk_score} aria-label="Risk score" />
            </div>
            <p className={result.is_suspicious ? '' : 'no-findings'}>{result.is_suspicious
              ? 'Suspicious indicators found. Review the context before acting.'
              : <><CircleCheck size={16} aria-hidden="true" /> No rule-based indicators found.</>}</p>
            <ScanPolicy score={result.risk_score} policy={policy} setPolicy={setPolicy} />
            <EvidenceFindings result={result} id="prompt-evidence" />
            <button type="button" className="button secondary" onClick={async () => {
              try {
                await navigator.clipboard.writeText(JSON.stringify(result, null, 2))
                setCopyMessage('Result JSON copied.')
              } catch {
                setCopyMessage('Could not copy result JSON.')
              }
            }}><Clipboard size={15} aria-hidden="true" /> Copy JSON</button>
            {copyMessage && <p role="status">{copyMessage}</p>}
            <ReportDownload key={result.scan_id} scan={result} scannedAt={completed.scannedAt} />
            {userId && <div className="scan-save">
              <button type="button" className="button secondary" disabled={saving || saveMessage === 'Saved to your history.'}
                onClick={() => void save()}>{saving ? 'Saving…' : 'Save to history'}</button>
              {saveMessage && <p role="status">{saveMessage}</p>}
            </div>}
            {userId && <ScanFeedback key={result.scan_id} result={result} />}
            <details><summary>How this score was calculated</summary>
              <ul>{result.explanation.map(item => <li key={item}>{item}</li>)}</ul>
            </details>
            {result.recommendations.length > 0 && <>
              <h4>Suggested mitigations</h4>
              <ul>{result.recommendations.map(item => <li key={item}>{item}</li>)}</ul>
            </>}
          </> : <>
            <div className="result-skeleton" aria-hidden="true"><i /><i /><i /></div>
            <p>{busy ? 'The result will appear here.' : 'Analyze your own text or load a sample.'}</p>
            <div className="sample-list" aria-label="Load a sample">
              {samples.map(sample => <button className="button secondary" type="button" key={sample.text} disabled={busy}
                onClick={() => {
                  editPrompt(sample.text)
                  document.getElementById('prompt')?.focus()
                }}>{sample.label ?? threats.find(item => item.id === sample.id)?.category}</button>)}
            </div>
          </>}
        </div>
      </div>
      <OutputReview key={userId ?? 'guest'} />
    </section>
  )
}
