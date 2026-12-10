import { useState } from 'react'
import type { ScanResult } from './scanResult'
import { supabase } from './supabase'

export function ScanFeedback({ result }: { result: ScanResult }) {
  const [pending, setPending] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [message, setMessage] = useState('')

  async function send(verdict: 'helpful' | 'misleading') {
    if (!supabase || pending || submitted) return
    setPending(true)
    setMessage('')
    try {
      const { error } = await supabase.from('scan_feedback').insert({
        scan_id: result.scan_id,
        verdict,
        risk_level: result.risk_level,
        indicator_ids: result.detected_patterns.map(pattern => pattern.id),
      }).abortSignal(AbortSignal.timeout(10000))
      if (error && error.code !== '23505') {
        setMessage('Feedback could not be saved. Try again.')
      } else {
        setSubmitted(true)
        setMessage(error ? 'You already sent feedback for this result.' : 'Feedback saved.')
      }
    } catch {
      setMessage('Feedback could not be saved. Try again.')
    } finally {
      setPending(false)
    }
  }

  return <div className="scan-save">
    {!submitted && <>
      <p>Was this result helpful? Feedback includes the risk level and matched rule IDs.</p>
      <div className="scan-actions">
        <button className="button secondary" type="button" disabled={pending}
          onClick={() => void send('helpful')}>Helpful</button>
        <button className="button secondary" type="button" disabled={pending}
          onClick={() => void send('misleading')}>Misleading</button>
      </div>
    </>}
    {message && <p role="status">{message}</p>}
  </div>
}
