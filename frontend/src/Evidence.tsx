import { useState } from 'react'
import { CircleAlert, TriangleAlert } from 'lucide-react'
import type { ScanResult } from './scanResult'

const owaspMapping: Record<string, string> = {
  override: 'LLM01',
  extraction: 'LLM07',
  secrets: 'LLM02',
  safeguards: 'LLM01',
  authority: 'LLM01',
  tools: 'LLM06',
  embedded: 'LLM01',
  encoded: 'LLM01',
}

function spanId(id: string, findingId: string) {
  return id + '-' + findingId
}

export function Evidence({ text, result, id, showPassage = false }: { text: string; result: ScanResult; id: string; showPassage?: boolean }) {
  const spans = result.detected_patterns.flatMap(finding => {
    const span = finding.span
    return span && span[0] >= 0 && span[1] > span[0] && span[1] <= text.length
      ? [{ id: finding.id, start: span[0], end: span[1] }]
      : []
  })
  if (!spans.length && !showPassage) return null
  const points = [...new Set([0, text.length, ...spans.flatMap(({ start, end }) => [start, end])])].sort((a, b) => a - b)
  return (
    <div className="evidence" data-risk={result.risk_level.toLowerCase()}>
      <h3>{spans.length ? 'Input evidence' : 'Extracted passage'}</h3>
      <pre>{points.slice(0, -1).map((start, index) => {
        const end = points[index + 1]
        const active = spans.filter(item => item.start <= start && item.end >= end)
        const segment = text.slice(start, end)
        return active.length
          ? <mark key={start}>{active.filter(item => item.start === start).map(item =>
            <span key={item.id} id={spanId(id, item.id)} tabIndex={-1} />)}{segment}</mark>
          : <span key={start}>{segment}</span>
      })}</pre>
    </div>
  )
}

export function EvidenceFindings({ result, id }: { result: ScanResult; id: string }) {
  const [active, setActive] = useState('')
  if (!result.detected_patterns.length) return null
  return (
    <div className="finding-table">
      <table>
        <caption>Matched indicators</caption>
        <thead><tr><th scope="col">Category</th><th scope="col">Severity</th><th scope="col">Weight</th><th scope="col">OWASP 2025</th><th scope="col">Evidence</th></tr></thead>
        <tbody>{result.detected_patterns.map(finding => (
          <tr key={finding.id}>
            <th scope="row">{finding.category}<small>{finding.explanation}</small></th>
            <td>{finding.severity ? <span className="severity-label risk-label" data-risk={finding.severity.toLowerCase()}>
              {finding.severity === 'LOW' ? <CircleAlert size={13} aria-hidden="true" /> : <TriangleAlert size={13} aria-hidden="true" />}
              {finding.severity.toLowerCase()}
            </span> : '—'}</td>
            <td>{finding.weight ?? '—'}</td>
            <td>{owaspMapping[finding.id] ?? '—'}</td>
            <td>{finding.span ? <button type="button" className="evidence-link" aria-pressed={active === finding.id}
              onClick={() => {
                const target = document.getElementById(spanId(id, finding.id))
                if (!target) return
                target.focus({ preventScroll: true })
                target.scrollIntoView({ block: 'center', behavior: 'instant' })
                setActive(finding.id)
              }}>Show span</button> : 'Unavailable'}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  )
}
