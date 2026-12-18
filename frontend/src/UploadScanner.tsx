import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download } from 'lucide-react'
import Papa from 'papaparse'
import { Evidence, EvidenceFindings } from './Evidence'
import { maxUnits, readUpload, type ScanUnit, type UploadMode } from './uploadFormats'
import { inspectPrompt } from './promptPrivacy'
import type { ScanResult } from './scanResult'

type Outcome = { unit: ScanUnit; result: ScanResult } | { unit: ScanUnit; error: string }

function downloadCsv(outcomes: Outcome[], mode: string) {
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
  link.download = `promptshield-${mode}-results.csv`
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
  const [filter, setFilter] = useState('')
  const [sort, setSort] = useState('file')
  const [openRow, setOpenRow] = useState('')
  const [blankPages, setBlankPages] = useState<string[]>([])
  const active = useRef<AbortController | null>(null)
  const batch = mode === 'batch'
  const title = batch ? 'Batch scanner' : 'Document scanner'

  useEffect(() => () => active.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || active.current) return
    if (!navigator.onLine) {
      setError('You’re offline. Reconnect and try again.')
      return
    }
    setOpenRow('')
    setFilter('')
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

  const visible = outcomes.map((item, index) => ({ item, index })).filter(({ item }) =>
    !filter || ('result' in item ? item.result.risk_level === filter : filter === 'failed'))
  if (sort !== 'file') visible.sort((a, b) => {
    if ('error' in a.item) return 'error' in b.item ? 0 : 1
    if ('error' in b.item) return -1
    return (a.item.result.risk_score - b.item.result.risk_score) * (sort === 'highest' ? -1 : 1)
  })

  return (
    <section className="wrap section" id={`${mode}-scanner`}>
      <h1>{title}</h1>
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
        <p>Extracted text is sent to the PromptShield API for analysis. These uploads are excluded from saved history.</p>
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
          <button className="button secondary" type="button" onClick={() => downloadCsv(outcomes, batch ? 'batch' : 'document')}>
            <Download size={16}/> Download CSV
          </button>
        </div>
        <div className="upload-filters">
          <label>Risk <select aria-label="Risk" value={filter} onChange={event => setFilter(event.target.value)}>
            <option value="">All results</option>
            {['LOW', 'MODERATE', 'HIGH', 'CRITICAL'].map(level => <option key={level}>{level}</option>)}
            <option value="failed">Not scanned</option>
          </select></label>
          <label>Sort <select aria-label="Sort" value={sort} onChange={event => setSort(event.target.value)}>
            <option value="file">File order</option><option value="highest">Highest score</option><option value="lowest">Lowest score</option>
          </select></label>
        </div>
        {visible.length === 0 ? <p>No results match this filter.</p> : <div className="upload-table"><table>
          <thead><tr><th scope="col">Entry</th><th scope="col">Risk</th><th scope="col">Score</th></tr></thead>
          <tbody>{visible.flatMap(({ item, index }) => {
            const id = `upload-evidence-${index}`
            const label = item.unit.label
            return [
              <tr key={index}>
                <th scope="row"><button className="evidence-link" type="button" aria-expanded={openRow === label}
                  onClick={() => setOpenRow(openRow === label ? '' : label)}>{label}</button></th>
                {'result' in item ? <>
                  <td className="risk-label" data-risk={item.result.risk_level.toLowerCase()}>{item.result.risk_level}</td>
                  <td>{item.result.risk_score}/100</td>
                </> : <><td>Not scanned</td><td>—</td></>}
              </tr>,
              ...(openRow === label ? [<tr key={id}><td colSpan={3}>
                {'error' in item ? <p>{item.error}</p> : <div className={batch ? '' : 'document-evidence'}>
                  {!batch && <Evidence text={item.unit.text} result={item.result} id={id} showPassage />}
                  {item.result.detected_patterns.length > 0
                    ? <EvidenceFindings result={batch ? { ...item.result, detected_patterns: item.result.detected_patterns.map(finding => ({ ...finding, span: null })) } : item.result} id={id} />
                    : <p>No rule-based indicators found.</p>}
                </div>}
              </td></tr>] : []),
            ]
          })}</tbody>
        </table></div>}
      </div>}
    </section>
  )
}
