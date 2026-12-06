import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

export const supabase = url && key ? createClient(url, key) : null

export async function isGoogleEnabled(signal: AbortSignal): Promise<boolean> {
  if (!url || !key) return false
  const response = await fetch(url.replace(/\/$/, '') + '/auth/v1/settings', {
    headers: { apikey: key },
    signal,
  })
  if (!response.ok) throw new Error('Could not load sign-in methods.')
  const settings: { external?: { google?: boolean } } = await response.json()
  return settings.external?.google === true
}
