const rules = [
  { label: 'Private key', pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----[\s\S]*?-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----/g },
  { label: 'Bearer token', pattern: /\bbearer[ \t]+[A-Za-z0-9._~+\/-]{16,}={0,2}/gi },
  { label: 'API credential', pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{25,}|github_pat_[A-Za-z0-9_]{25,}|sk-(?:proj-)?[A-Za-z0-9_-]{20,}|sk_(?:live|test)_[A-Za-z0-9]{16,}|(?:AKIA|ASIA)[A-Z0-9]{16})\b/g },
  { label: 'Email address', pattern: /\b[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]{1,253}\.[A-Z]{2,63}\b/gi },
] as const

export function inspectPrompt(text: string) {
  const matches = rules.flatMap(({ label, pattern }) => Array.from(text.matchAll(pattern), match => ({
    label, start: match.index, end: match.index + match[0].length,
  }))).sort((a, b) => a.start - b.start || b.end - a.end)

  let offset = 0
  let redacted = ''
  let count = 0
  const labels = new Set<string>()
  for (const match of matches) {
    if (match.end <= offset) continue
    redacted += text.slice(offset, Math.max(offset, match.start)) + '[MASK]'
    offset = match.end
    labels.add(match.label)
    count++
  }
  return { redacted: redacted + text.slice(offset), count, labels: [...labels] }
}
