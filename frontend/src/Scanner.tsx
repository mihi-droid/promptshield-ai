import { useState, type FormEvent } from 'react'
import { ScanLine } from 'lucide-react'

interface ScanResult {
  risk_score: number
  risk_level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'
  is_suspicious: boolean
  detected_patterns: { id: string; category: string; explanation: string }[]
  explanation: string[]
  recommendations: string[]
}

export function Scanner({ apiBaseUrl, timeout }: { apiBaseUrl: string; timeout: number }) {
  const [prompt, setPrompt] = useState('')
  const [result, setResult] = useState<ScanResult | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !prompt.trim()) return
    setBusy(true)
    setResult(null)
    setError('')
    try {
      const response = await fetch(apiBaseUrl + '/api/v1/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
        signal: AbortSignal.timeout(timeout),
      })
      if (response.status === 429) {
        setError('The public scan limit has been reached. Try again shortly.')
      } else if (response.status === 422 || response.status === 413) {
        setError('Enter a valid prompt of up to 8,000 characters.')
      } else if (!response.ok) {
        setError('The scanner is temporarily unavailable. Try again shortly.')
      } else {
        setResult(await response.json() as ScanResult)
      }
    } catch {
      setError('The scanner did not respond. Try again shortly.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="wrap section" id="scanner">
      <p className="eyebrow"><ScanLine size={16}/> PROMPT SCANNER</p>
      <h2>Analyze prompt text</h2>
      <p className="section-copy">Use sample or nonconfidential text. The API processes the text on Render and does not save scans.</p>
      <div className="scanner-grid">
        <form className="card" onSubmit={submit} aria-busy={busy}>
          <label htmlFor="prompt"><strong>Prompt</strong></label>
          <textarea id="prompt" required maxLength={8000} rows={7} value={prompt} disabled={busy}
            onChange={event => { setPrompt(event.target.value); setResult(null); setError('') }}
            placeholder="Paste a prompt to analyze…" />
          <div className="scan-actions">
            <button className="button primary" disabled={busy || !prompt.trim()}>Analyze prompt</button>
            <button className="button secondary" type="button" disabled={busy || !prompt}
              onClick={() => { setPrompt(''); setResult(null); setError('') }}>Clear</button>
            <span>{prompt.length.toLocaleString()} / 8,000</span>
          </div>
          {busy && <p className="scan-feedback" role="status">Analyzing prompt…</p>}
          {error && <p className="scan-feedback" role="alert">{error}</p>}
        </form>
        <div className="card scan-result" aria-live="polite">
          <h3>Scan result</h3>
          {result ? <>
            <p className="scan-risk"><strong>{result.risk_score} / 100</strong> · {result.risk_level.toLowerCase()} risk</p>
            <p>{result.is_suspicious ? 'Suspicious indicators found. Review the context before acting.' : 'No rule-based indicators found. A low score does not establish safety.'}</p>
            {result.detected_patterns.length > 0 && <ul>{result.detected_patterns.map(item =>
              <li key={item.id}><strong>{item.category}.</strong> {item.explanation}</li>
            )}</ul>}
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
