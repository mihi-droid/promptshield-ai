import { useState } from 'react'
import { Download } from 'lucide-react'
import type { ScanResult } from './scanResult'

export function ReportDownload({ scan, scannedAt }: { scan: ScanResult; scannedAt: Date }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function download() {
    setPending(true)
    setError('')
    try {
      const { createScanReport } = await import('./scanReport')
      const report = createScanReport(scan, scannedAt)
      report.save(`promptshield-report-${scan.scan_id}.pdf`)
    } catch {
      setError('Could not generate the PDF. Try again.')
    } finally {
      setPending(false)
    }
  }

  return <div className="scan-save">
    <button className="button secondary" type="button" disabled={pending} onClick={() => void download()}>
      <Download size={16} /> {pending ? 'Preparing report…' : 'Download PDF report'}
    </button>
    {error && <p role="alert">{error}</p>}
  </div>
}
