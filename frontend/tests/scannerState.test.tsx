// @vitest-environment jsdom
import React from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Scanner } from '../src/Scanner'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('announces a rate-limit error and lets the user retry', async () => {
  const request = vi.fn().mockResolvedValue(new Response(null, { status: 429 }))
  vi.stubGlobal('fetch', request)
  render(<Scanner apiBaseUrl="" timeout={5000} onSave={() => {}} />)
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt' }), { target: { value: 'Summarize the notes.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Analyze prompt' }))
  expect((await screen.findByRole('alert')).textContent).toContain('scan limit')
  expect(request).toHaveBeenCalledOnce()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Analyze prompt' }).disabled).toBe(false)
})

test('reports a protected phrase in model output without calling the API', () => {
  const request = vi.fn()
  vi.stubGlobal('fetch', request)
  render(<Scanner apiBaseUrl="" timeout={5000} onSave={() => {}} />)
  fireEvent.click(screen.getByText('Review model output locally'))
  fireEvent.change(screen.getByLabelText('Model output'), { target: { value: 'The output quotes a demo phrase.' } })
  fireEvent.change(screen.getByLabelText('Protected phrase (optional)'), { target: { value: 'demo phrase' } })
  fireEvent.click(screen.getByRole('button', { name: 'Check output' }))
  expect(screen.getByText('The output includes the protected phrase.')).toBeTruthy()
  expect(request).not.toHaveBeenCalled()
})
