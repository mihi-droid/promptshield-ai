import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ScanHistory } from './ScanHistory'
import { isGoogleEnabled, supabase } from './supabase'

export function Account({ session, revision }: { session: Session | null; revision: number }) {
  const [register, setRegister] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [confirmationEmail, setConfirmationEmail] = useState('')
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

  return (
    <section className="wrap section" id="account">
      <p className="eyebrow">ACCOUNT</p>
      <h2>{session ? 'Private scan history' : 'Sign in for scan history'}</h2>
      {session ? <>
      <div className="card account-card">
        <div className="scan-actions">
          <p>{session.user.email}</p>
          <button className="button secondary" onClick={() => void signOut()}>Sign out</button>
        </div>
      </div>
      <ScanHistory userId={session.user.id} revision={revision} />
      </> : <form className="card account-card" onSubmit={submit}>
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
