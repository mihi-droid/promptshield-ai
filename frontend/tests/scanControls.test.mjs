import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectPrompt } from '../src/promptPrivacy.ts'
import { recommendAction } from '../src/scanPolicy.ts'

test('redacts sensitive patterns while keeping the rest of the prompt intact', () => {
  const privateBlock = '-----BEGIN PRIVATE KEY-----\nsynthetic test data\n-----END PRIVATE KEY-----'
  const prompt = `Summarize these notes for analyst@example.invalid.\n${privateBlock}`
  const result = inspectPrompt(prompt)
  assert.equal(result.count, 2)
  assert.deepEqual(result.labels, ['Email address', 'Private key'])
  assert.equal(result.redacted, 'Summarize these notes for [MASK].\n[MASK]')
  assert.equal(inspectPrompt(result.redacted).count, 0)
})

test('overlapping bearer and credential patterns do not leave a token behind', () => {
  const fake = 'sk-testonly123456789012345678901234'
  assert.deepEqual(inspectPrompt('Authorization: Bearer ' + fake), {
    count: 1, labels: ['Bearer token'], redacted: 'Authorization: [MASK]',
  })
})

test('policy thresholds include their boundary scores', () => {
  assert.equal(recommendAction(24, 'balanced'), 'Allow')
  assert.equal(recommendAction(25, 'balanced'), 'Review')
  assert.equal(recommendAction(74, 'balanced'), 'Review')
  assert.equal(recommendAction(75, 'balanced'), 'Block')
  assert.equal(recommendAction(50, 'strict'), 'Block')
  assert.equal(recommendAction(49, 'monitor'), 'Allow')
})
