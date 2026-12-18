import { recommendAction, scanPolicies, type PolicyKey } from './scanPolicy'

export function ScanPolicy({ score, policy, setPolicy }: { score: number; policy: PolicyKey; setPolicy: (key: PolicyKey) => void }) {
  const { reviewAt, blockAt } = scanPolicies[policy]
  const recommendation = recommendAction(score, policy)
  return (
    <div className="scan-policy">
      <label htmlFor="scan-policy"><strong>Security policy</strong></label>
      <select id="scan-policy" value={policy} onChange={event => setPolicy(event.target.value as PolicyKey)}>
        {Object.entries(scanPolicies).map(([key, config]) => <option key={key} value={key}>{config.label}</option>)}
      </select>
      <p role="status"><strong>Recommended action: {recommendation}</strong></p>
      <div className="policy-track" data-policy={policy} aria-hidden="true">
        <meter min={0} max={100} value={score} />
        <i className="review-marker" /><i className="block-marker" />
      </div>
      <p>Review at {reviewAt}/100 and block at {blockAt}/100. This recommendation is for analyst review. Enforcement belongs in your application.</p>
    </div>
  )
}
