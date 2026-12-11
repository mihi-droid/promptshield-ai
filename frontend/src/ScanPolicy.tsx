import { useState } from 'react'
import { recommendAction, scanPolicies, type PolicyKey } from './scanPolicy'

export function ScanPolicy({ score }: { score: number }) {
  const [policy, setPolicy] = useState<PolicyKey>('balanced')
  const { reviewAt, blockAt } = scanPolicies[policy]
  const recommendation = recommendAction(score, policy)
  return (
    <div className="scan-policy">
      <label htmlFor="scan-policy"><strong>Security policy</strong></label>
      <select id="scan-policy" value={policy} onChange={event => setPolicy(event.target.value as PolicyKey)}>
        {Object.entries(scanPolicies).map(([key, config]) => <option key={key} value={key}>{config.label}</option>)}
      </select>
      <p role="status"><strong>Recommended action: {recommendation}</strong></p>
      <p>Review at {reviewAt}/100 and block at {blockAt}/100. This recommendation is for analyst review. Enforcement belongs in your application.</p>
    </div>
  )
}
