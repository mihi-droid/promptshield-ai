export interface ScanResult {
  scan_id: string
  risk_score: number
  risk_level: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'
  is_suspicious: boolean
  detected_patterns: { id: string; category: string; explanation: string; weight?: number; severity?: ScanResult['risk_level']; span?: [number, number] | null }[]
  explanation: string[]
  recommendations: string[]
}
