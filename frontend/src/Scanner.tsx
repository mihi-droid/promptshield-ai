import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ScanLine } from 'lucide-react'
import { supabase } from './supabase'

import { inspectPrompt } from './promptPrivacy'
import { ScanPolicy } from './ScanPolicy'
import { ReportDownload } from './ReportDownload'
import { ScanFeedback } from './ScanFeedback'
import type { ScanResult } from './scanResult'

export function Scanner({ apiBaseUrl, timeout, userId, accessToken, onSave }: {
  apiBaseUrl: string; timeout: number; userId?: string; accessToken?: string; onSave: () => void
}) {
  const [prompt, setPrompt] = useState('')
  const privacy = useMemo(() => inspectPrompt(prompt), [prompt])
  const [completed, setCompleted] = useState<{ scan: ScanResult; scannedAt: Date } | null>(null)
  const result = completed?.scan
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveMessage, setSaveMessage] = useState('')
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
    const controller = new AbortController()
    activeScan.current = controller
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
      <p className="eyebrow"><ScanLine size={16}/> PROMPT SCANNER</p>
      <h2>Analyze prompt text</h2>
      <p className="section-copy">Use sample or nonconfidential text. Render analyzes the text. Saving a result stores its score and date without the prompt.</p>
      <div className="scanner-grid">
        <form className="card" onSubmit={submit} aria-busy={busy}>
          <label htmlFor="prompt"><strong>Prompt</strong></label>
          <textarea id="prompt" required maxLength={8000} rows={7} value={prompt}
            onChange={event => editPrompt(event.target.value)}
            placeholder="Paste a prompt to analyze…" />
          {privacy.count > 0 && <div className="scan-privacy">
            <p role="status"><strong>Review before sending.</strong> This prompt contains {privacy.count} potential sensitive
              {privacy.count === 1 ? ' value' : ' values'} ({privacy.labels.join(', ').toLowerCase()}).</p>
            <button type="button" className="button secondary" onClick={() => editPrompt(privacy.redacted)}>
              Redact detected values
            </button>
          </div>}
          <div className="scan-actions">
            <button className="button primary" disabled={busy || saving || !prompt.trim() || privacy.count > 0}>Analyze prompt</button>
            <button className="button secondary" type="button" disabled={!prompt}
              onClick={() => editPrompt('')}>Clear</button>
            {busy && <button className="button secondary" type="button" onClick={cancelScan}>Cancel scan</button>}
            <span>{prompt.length.toLocaleString()} / 8,000</span>
          </div>
          {busy && <p className="scan-feedback" role="status">Analyzing prompt…</p>}
          {error && <p className="scan-feedback" role="alert">{error}</p>}
        </form>
        <div className="card scan-result" aria-live="polite">
          <h3>Scan result</h3>
          {completed && result ? <>
            <div className="risk-overview" data-risk={result.risk_level.toLowerCase()}>
              <p className="scan-risk"><strong>{result.risk_score}<small> / 100</small></strong>
                <span>{result.risk_level.toLowerCase()} risk</span></p>
              <meter min={0} max={100} value={result.risk_score} aria-label="Risk score" />
            </div>
            <p>{result.is_suspicious ? 'Suspicious indicators found. Review the context before acting.' : 'No rule-based indicators found. A low score does not establish safety.'}</p>
            {result.detected_patterns.length > 0 && <ul>{result.detected_patterns.map(item =>
              <li key={item.id}><strong>{item.category}.</strong> {item.explanation}</li>
            )}</ul>}
            <ScanPolicy score={result.risk_score} />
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
          </> : <p>Submit a prompt to see its risk score, matched indicators, and suggested mitigations.</p>}
        </div>
      </div>
    </section>
  )
}
