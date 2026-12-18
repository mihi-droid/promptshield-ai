import { useState } from 'react'
import { inspectPrompt } from './promptPrivacy'

export function OutputReview() {
  const [output, setOutput] = useState('')
  const [protectedPhrase, setProtectedPhrase] = useState('')
  const [findings, setFindings] = useState<string[] | null>(null)

  return (
    <details className="output-review">
      <summary>Review model output locally</summary>
      <p>Check for possible credentials, external links or images, and an optional protected phrase. Text stays in this browser.</p>
      <form onSubmit={event => {
        event.preventDefault()
        const labels = inspectPrompt(output).labels
        const phrase = protectedPhrase.trim()
        const checks = [...labels.map(label => `Possible ${label.toLowerCase()} in the output.`)]
        if (/!\[[^\]\r\n]*\]\(\s*<?https?:\/\//i.test(output)) checks.push('External Markdown image. Review before rendering it.')
        if (/https?:\/\//i.test(output)) checks.push('External URL. Verify its destination before opening it.')
        if (phrase && output.normalize('NFKC').toLowerCase().includes(phrase.normalize('NFKC').toLowerCase())) {
          checks.push('The output includes the protected phrase.')
        }
        setFindings(checks)
      }}>
        <label>Model output<textarea required rows={4} maxLength={8000} value={output} onChange={event => {
          setOutput(event.target.value)
          setFindings(null)
        }} /></label>
        <label>Protected phrase (optional)<input type="password" autoComplete="off" value={protectedPhrase}
          maxLength={512} onChange={event => {
            setProtectedPhrase(event.target.value)
            setFindings(null)
          }} /></label>
        <div className="scan-actions">
          <button type="submit" className="button secondary" disabled={!output.trim()}>Check output</button>
          <button type="button" className="button secondary" onClick={() => {
            setOutput('')
            setProtectedPhrase('')
            setFindings(null)
          }}>Clear output</button>
        </div>
      </form>
      <div aria-live="polite">{findings && (findings.length
        ? <ul>{findings.map(finding => <li key={finding}>{finding}</li>)}</ul>
        : <p>No local indicators found.</p>)}</div>
    </details>
  )
}
