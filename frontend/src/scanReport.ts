import { jsPDF } from 'jspdf'
import type { ScanResult } from './scanResult'

const margin = 18
const pageBottom = 276

export function createScanReport(scan: ScanResult, scannedAt: Date) {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true })
  pdf.setProperties({ title: 'PromptShield AI scan report', subject: 'Prompt-injection risk assessment' })
  let y = margin

  function write(text: string, size = 10, bold = false) {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal')
    pdf.setFontSize(size)
    const lineHeight = size * 0.44 + 1
    const lines: string[] = pdf.splitTextToSize(text, 210 - margin * 2)
    for (const line of lines) {
      if (y + lineHeight > pageBottom) {
        pdf.addPage()
        y = margin
      }
      pdf.text(line, margin, y)
      y += lineHeight
    }
  }

  function section(title: string, lines: string[]) {
    y += 3
    if (y + 15 > pageBottom) {
      pdf.addPage()
      y = margin
    }
    write(title, 13, true)
    lines.forEach(line => write(line))
  }

  write('PromptShield AI', 20, true)
  write('Prompt scan report', 15)
  y += 4
  write(`Scan ID: ${scan.scan_id}`)
  write(`Scan date (UTC): ${scannedAt.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC')}`)
  write(`Risk: ${scan.risk_level} | Score: ${scan.risk_score}/100`, 13, true)
  write(scan.is_suspicious ? 'Suspicious indicators found. Review context before acting.'
    : 'No rule-based indicators found. A low score does not establish safety.')

  section('Matched indicators', scan.detected_patterns.length
    ? scan.detected_patterns.map(pattern => `${pattern.category}: ${pattern.explanation}`)
    : ['No rule-based indicators matched.'])
  section('Score explanation', scan.explanation.length ? scan.explanation : ['No scoring details returned.'])
  section('Suggested mitigations', scan.recommendations.length
    ? scan.recommendations : ['No indicator-specific mitigations returned.'])
  section('Review note', [
    'This is an advisory scanner result. A flagged result is not a confirmed security incident.',
    'The original prompt is excluded from this report.',
  ])

  const pageCount = pdf.getNumberOfPages()
  for (let page = 1; page <= pageCount; page++) {
    pdf.setPage(page)
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(9)
    pdf.setTextColor(90)
    pdf.text(`PromptShield AI | ${page} / ${pageCount}`, margin, 287)
  }
  return pdf
}
