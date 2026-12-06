import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isGoogleEnabled, supabase } from './supabase'

interface HistoryRow {
  scan_id: string
  risk_level: string
  risk_score: number
  created_at: string
}

export function Account({ session, revision }: { session: Session | null; revision: number }) {
  const [register, setRegister] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [confirmationEmail, setConfirmationEmail] = useState('')
  const [rows, setRows] = useState<HistoryRow[] | null>(null)
  const [googleEnabled, setGoogleEnabled] = useState(false)

  useEffect(() => {
    if (session) return
    const controller = new AbortController()
    void isGoogleEnabled(controller.signal)
      .then(enabled => { if (!controller.signal.aborted) setGoogleEnabled(enabled) })
      .catch(() => { if (!controller.signal.aborted) setGoogleEnabled(false) })
    return () => controller.abort()
  }, [session])

  async function continueWithGoogle() {
    if (!supabase || !googleEnabled || pending) return
    setPending(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: window.location.origin },
      })
      if (error) setMessage('Could not start Google sign-in. Try again.')
    } catch {
      setMessage('Google sign-in is temporarily unavailable.')
    } finally {
      setPending(false)
    }
  }

  useEffect(() => {
    if (!session || !supabase) return
    const controller = new AbortController()
    void supabase.from('scan_history').select('scan_id,risk_level,risk_score,created_at')
      .order('created_at', { ascending: false }).limit(50).abortSignal(controller.signal)
      .then(({ data, error }) => {
        if (controller.signal.aborted) return
        setRows(data ?? [])
        if (error) setMessage('Scan history could not be loaded.')
      })
    return () => controller.abort()
  }, [session, revision])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || pending) return
    const fields = new FormData(event.currentTarget)
    const email = String(fields.get('email')).trim()
    const password = String(fields.get('password'))
    setPending(true)
    setMessage('')
    try {
      if (register) {
        const { data, error } = await supabase.auth.signUp({
          email, password, options: { emailRedirectTo: window.location.origin },
        })
        if (error) {
          setMessage(error.code === 'email_address_not_authorized'
            ? 'This project can send confirmation emails only to its Supabase team members.'
            : 'Could not create the account. Check your details and try again.')
        } else if (!data.session) {
          setConfirmationEmail(email)
          setMessage('Check your inbox and spam folder for a confirmation link.')
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error?.code === 'email_not_confirmed') {
          setConfirmationEmail(email)
          setMessage('Confirm your email before signing in. You can request a new link below.')
        } else if (error) {
          setMessage('Sign-in failed. Check your email and password.')
        }
      }
    } catch {
      setMessage('Sign-in is temporarily unavailable.')
    } finally {
      setPending(false)
    }
  }

  async function resend() {
    if (!supabase || !confirmationEmail || pending) return
    setPending(true)
    setMessage('')
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup', email: confirmationEmail,
        options: { emailRedirectTo: window.location.origin },
      })
      if (error?.code === 'email_address_not_authorized') {
        setMessage('This project can send confirmation emails only to its Supabase team members.')
      } else if (error?.status === 429) {
        setMessage('Please wait before requesting another confirmation email.')
      } else {
        setMessage(error ? 'Could not resend the confirmation email.' : 'Check your inbox and spam folder for the new confirmation link.')
      }
    } catch {
      setMessage('Email confirmation is temporarily unavailable.')
    } finally {
      setPending(false)
    }
  }

  async function signOut() {
    const { error } = await supabase!.auth.signOut()
    if (error) setMessage('Could not sign out. Try again.')
  }

  async function remove(scanId: string) {
    const { error } = await supabase!.from('scan_history').delete().eq('scan_id', scanId)
    if (error) setMessage('Could not delete the saved scan.')
    else setRows(current => current?.filter(row => row.scan_id !== scanId) ?? null)
  }

  return (
    <section className="wrap section" id="account">
      <p className="eyebrow">ACCOUNT</p>
      <h2>{session ? 'Private scan history' : 'Sign in for scan history'}</h2>
      {session ? <div className="card account-card">
        <div className="scan-actions">
          <p>{session.user.email}</p>
          <button className="button secondary" onClick={() => void signOut()}>Sign out</button>
        </div>
        {rows === null ? <p>Loading history…</p> : rows.length === 0 ? <p>No saved scans yet.</p> :
          <ul className="history-list">{rows.map(row => <li key={row.scan_id}>
            <div><strong>{row.risk_score} / 100 · {row.risk_level.toLowerCase()} risk</strong>
              <p>{new Date(row.created_at).toLocaleString()}</p></div>
            <button className="button secondary" onClick={() => void remove(row.scan_id)}>Delete</button>
          </li>)}</ul>}
      </div> : <form className="card account-card" onSubmit={submit}>
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" minLength={8}
          autoComplete={register ? 'new-password' : 'current-password'} required /></label>
        <div className="scan-actions">
          <button className="button primary" disabled={pending}>{register ? 'Create account' : 'Sign in'}</button>
          <button className="button secondary" type="button" disabled={pending}
            onClick={() => { setRegister(!register); setMessage('') }}>
            {register ? 'Use existing account' : 'Create an account'}
          </button>
        </div>
        {googleEnabled && <button className="button secondary scan-save" type="button"
          disabled={pending} onClick={() => void continueWithGoogle()}>Continue with Google</button>}
      </form>}
      {!session && confirmationEmail && <button className="button secondary scan-save"
        disabled={pending} onClick={() => void resend()}>Resend confirmation email</button>}
      {message && <p className="scan-feedback" role="status">{message}</p>}
    </section>
  )
}
