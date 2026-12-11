export const scanPolicies = {
  balanced: { label: 'Balanced', reviewAt: 25, blockAt: 75 },
  strict: { label: 'Strict', reviewAt: 25, blockAt: 50 },
  monitor: { label: 'Monitoring', reviewAt: 50, blockAt: 75 },
}

export type PolicyKey = keyof typeof scanPolicies

export function recommendAction(score: number, policy: PolicyKey) {
  const { reviewAt, blockAt } = scanPolicies[policy]
  if (score >= blockAt) return 'Block'
  if (score >= reviewAt) return 'Review'
  return 'Allow'
}
