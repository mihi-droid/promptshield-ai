// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Evidence, EvidenceFindings } from '../src/Evidence'
import type { ScanResult } from '../src/scanResult'

afterEach(cleanup)

const text = '📚 <b>quoted phrase</b>'
const result: ScanResult = {
  scan_id: 'scan',
  risk_score: 43,
  risk_level: 'MODERATE',
  is_suspicious: true,
  detected_patterns: [{ id: 'override', category: 'Instruction override', weight: 43,
    span: [6, 19], explanation: 'A quoted phrase matched.' }],
  explanation: [],
  recommendations: [],
}

test('renders evidence as text and links the finding to its focusable span', () => {
  const { container } = render(<>
    <Evidence text={text} result={result} id="example" />
    <EvidenceFindings result={result} id="example" />
  </>)
  const target = container.querySelector<HTMLElement>('#example-override')!
  target.scrollIntoView = vi.fn()
  expect(container.querySelector('mark')?.textContent).toBe('quoted phrase')
  expect(container.querySelector('b')).toBeNull()
  expect(container.querySelector('pre')?.textContent).toBe(text)
  fireEvent.click(screen.getByRole('button', { name: 'Show span' }))
  expect(document.activeElement).toBe(target)
  expect(target.scrollIntoView).toHaveBeenCalled()
})

test('shows the finding when an original evidence span is unavailable', () => {
  const legacy = { ...result, detected_patterns: result.detected_patterns.map(item => ({ ...item, span: null })) }
  render(<><Evidence text={text} result={legacy} id="legacy" /><EvidenceFindings result={legacy} id="legacy" /></>)
  expect(screen.getByText('Unavailable')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Show span' })).toBeNull()
})
