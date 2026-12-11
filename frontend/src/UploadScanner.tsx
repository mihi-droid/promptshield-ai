import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download, FileText, ListChecks } from 'lucide-react'
import Papa from 'papaparse'
import { maxUnits, readUpload, type ScanUnit, type UploadMode } from './uploadFormats'
import { inspectPrompt } from './promptPrivacy'
import type { ScanResult } from './scanResult'

type Outcome = { unit: ScanUnit; result: ScanResult } | { unit: ScanUnit; error: string }

function downloadCsv(outcomes: Outcome[]) {
  const csv = Papa.unparse({
    fields: ['entry', 'status', 'risk_score', 'risk_level', 'indicators', 'details'],
    data: outcomes.map(item => 'result' in item
      ? [item.unit.label, 'Scanned', item.result.risk_score, item.result.risk_level,
        item.result.detected_patterns.map(pattern => pattern.category).join(' | '), '']
      : [item.unit.label, 'Not scanned', '', '', '', item.error]),
  }, { escapeFormulae: true })
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'promptshield-batch-results.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function UploadScanner({ mode, apiBaseUrl, timeout, accessToken }: {
  mode: UploadMode; apiBaseUrl: string; timeout: number; accessToken?: string
}) {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [redact, setRedact] = useState(false)
  const [redactedCount, setRedactedCount] = useState(0)
  const [progress, setProgress] = useState('')
  const [outcomes, setOutcomes] = useState<Outcome[]>([])
  const [error, setError] = useState('')
  const [blankPages, setBlankPages] = useState<string[]>([])
  const active = useRef<AbortController | null>(null)
  const batch = mode === 'batch'
  const title = batch ? 'Batch scanner' : 'Document scanner'
  const Icon = batch ? ListChecks : FileText

  useEffect(() => () => active.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || active.current) return
    const controller = new AbortController()
    active.current = controller
    setBusy(true)
    setError('')
    setOutcomes([])
    setRedactedCount(0)
    setBlankPages([])
    setProgress('Reading file…')

    try {
      const extraction = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])
      const { units, blankPages } = await readUpload(file, mode, extraction)
      extraction.throwIfAborted()
      setBlankPages(blankPages)
      const checked = units.map(unit => ({ unit, privacy: inspectPrompt(unit.text) }))
      const sensitiveCount = checked.reduce((sum, row) => sum + row.privacy.count, 0)
      if (sensitiveCount && !redact) {
        setError(`Found ${sensitiveCount} potential sensitive values. Select redaction or edit the file before scanning.`)
        return
      }
      setRedactedCount(sensitiveCount)
      const safeUnits = checked.map(({ unit, privacy }) => ({ ...unit, text: privacy.redacted }))
      const results: Outcome[] = []
      let stopReason = ''
      for (const [index, unit] of safeUnits.entries()) {
        if (controller.signal.aborted) break
        setProgress(`Scanning ${index + 1} of ${units.length}…`)
        if (stopReason) {
          results.push({ unit, error: stopReason })
          continue
        }
        try {
          const response = await fetch(apiBaseUrl + '/api/v1/scan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
            body: JSON.stringify({ prompt: unit.text }),
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(timeout)]),
          })
          if (response.ok) {
            const result: ScanResult = await response.json()
            if (!controller.signal.aborted) results.push({ unit, result })
          } else if (response.status === 429) {
            stopReason = 'Scan limit reached. Try again in a minute.'
            results.push({ unit, error: stopReason })
          } else if (response.status === 401) {
            stopReason = 'Your session is no longer valid. Sign in again to scan.'
            results.push({ unit, error: stopReason })
          } else if (response.status === 422 || response.status === 413) {
            results.push({ unit, error: 'The scanner rejected this text.' })
          } else {
            stopReason = 'The scanner is temporarily unavailable. Try again shortly.'
            results.push({ unit, error: stopReason })
          }
        } catch {
          if (controller.signal.aborted) break
          stopReason = 'The scanner did not respond. Try again shortly.'
          results.push({ unit, error: stopReason })
        }
      }
      if (active.current === controller) {
        setOutcomes(results)
        if (controller.signal.aborted) setError('Scan cancelled. Completed results are shown below.')
      }
    } catch (cause) {
      if (controller.signal.aborted) setError('Scan cancelled.')
      else if (cause instanceof DOMException && cause.name === 'TimeoutError') {
        setError('Reading the file took too long. Try a smaller file.')
      } else setError(cause instanceof Error ? cause.message : 'Could not read this file.')
    } finally {
      if (active.current === controller) {
        active.current = null
        setBusy(false)
        setProgress('')
      }
    }
  }

  const scanned = outcomes.filter(item => 'result' in item).length
  const flagged = outcomes.filter(item => 'result' in item && item.result.is_suspicious).length

  return (
    <section className="wrap section" id={`${mode}-scanner`}>
      <p className="eyebrow"><Icon size={16}/> {batch ? 'MULTIPLE PROMPTS' : 'DOCUMENT REVIEW'}</p>
      <h2>{title}</h2>
      <p className="section-copy">{batch
        ? 'Upload a UTF-8 TXT file with one prompt per line, a CSV with a prompt column, or a JSON array of prompts.'
        : 'Scan selectable text from PDFs, plain text, and Markdown. Suspicious passages are highlighted below.'}</p>
      <form className="card upload-form" onSubmit={submit}>
        <label htmlFor={`${mode}-file`}><strong>{batch ? 'Batch file' : 'Document file'}</strong></label>
        <input id={`${mode}-file`} type="file" accept={batch ? '.txt,.csv,.json' : '.txt,.md,.pdf'}
          disabled={busy} required onChange={event => {
            setFile(event.target.files?.[0] ?? null)
            setError('')
            setOutcomes([])
            setRedactedCount(0)
            setBlankPages([])
          }} />
        <p>{batch ? `256 KiB max · ${maxUnits} prompts · 8,000 characters per prompt`
          : `2 MiB max · 12 PDF pages · ${maxUnits} passages`}</p>
        <label className="upload-redaction">
          <input type="checkbox" checked={redact} disabled={busy} onChange={event => setRedact(event.target.checked)} />
          Redact detected sensitive values before scanning
        </label>
        {redactedCount > 0 && <p role="status">Redacted {redactedCount} potential sensitive values in the extracted text.</p>}
        <p>Extracted text is sent to Render for analysis. These uploads are excluded from saved history.</p>
        <div className="scan-actions">
          <button className="button primary" disabled={!file || busy}>{batch ? 'Scan batch' : 'Scan document'}</button>
          {busy && <button className="button secondary" type="button" onClick={() => active.current?.abort()}>Cancel scan</button>}
        </div>
        {progress && <p className="scan-feedback" role="status">{progress}</p>}
        {error && <p className="scan-feedback" role="alert">{error}</p>}
        {blankPages.length > 0 && <p className="scan-feedback" role="status">
          No selectable text on {blankPages.join(', ')}. These pages were skipped. Use OCR for image-only pages.
        </p>}
      </form>
      {outcomes.length > 0 && <div className="card upload-results">
        <div className="scan-actions">
          <strong>{scanned} scanned · {flagged} flagged{outcomes.length > scanned ? ` · ${outcomes.length - scanned} not scanned` : ''}</strong>
          {batch && <button className="button secondary" type="button" onClick={() => downloadCsv(outcomes)}>
            <Download size={16}/> Download CSV
          </button>}
        </div>
        <ul className="upload-list">{outcomes.map(item => <li key={item.unit.label}>
          <strong>{item.unit.label}</strong>
          {'error' in item ? <p>{item.error}</p> : <>
            <p>{item.result.risk_score}/100 · {item.result.risk_level.toLowerCase()} risk
              {item.result.is_suspicious ? ' · Suspicious indicators found' : ' · No rule-based indicators'}</p>
            {!batch && item.result.is_suspicious && <blockquote><mark>{item.unit.text}</mark></blockquote>}
            {item.result.detected_patterns.length > 0 && <ul>{item.result.detected_patterns.map(pattern =>
              <li key={pattern.id}><strong>{pattern.category}.</strong> {pattern.explanation}</li>
            )}</ul>}
          </>}
        </li>)}</ul>
      </div>}
    </section>
  )
}
