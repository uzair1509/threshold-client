import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { sb } from '../lib/supabase'

export default function ResetPassword() {
  const [checking, setChecking] = useState(true)
  const [validLink, setValidLink] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [done, setDone] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    // The emailed link authenticates the visitor via a token in the URL
    // fragment, which supabase-js exchanges for a session automatically
    // (detectSessionInUrl). Wait for that session before showing the form,
    // so an expired or already-used link fails clearly instead of
    // rendering a form for nobody.
    let cancelled = false
    sb.auth.getSession().then(({ data }) => {
      if (cancelled) return
      setValidLink(!!data.session)
      setChecking(false)
    })
    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      if (session) {
        setValidLink(true)
        setChecking(false)
      }
    })
    return () => { cancelled = true; sub.subscription.unsubscribe() }
  }, [])

  async function submit() {
    setError(null)
    if (password.length < 8) {
      setError('Make it at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Those two don’t match.')
      return
    }
    setBusy(true)
    try {
      const { error: err } = await sb.auth.updateUser({ password })
      if (err) throw err
      // The recovery link logged the student in just to allow the change;
      // sign that session back out so they land on a clean sign-in form.
      await sb.auth.signOut()
      setDone(true)
      setTimeout(() => navigate('/auth', { replace: true }), 1600)
    } catch (e) {
      setError(readable(e))
    } finally {
      setBusy(false)
    }
  }

  if (checking) {
    return (
      <div className="page page--narrow">
        <header className="masthead">
          <h1>Reset password</h1>
          <p className="lede">Checking your reset link&hellip;</p>
        </header>
      </div>
    )
  }

  if (!validLink) {
    return (
      <div className="page page--narrow">
        <header className="masthead">
          <h1>Link expired</h1>
          <p className="lede">
            This password reset link is invalid or has expired. Request a new
            one from the sign-in page.
          </p>
        </header>
        <button className="btn btn--auto" onClick={() => navigate('/auth')}>
          Back to sign in
        </button>
      </div>
    )
  }

  if (done) {
    return (
      <div className="page page--narrow">
        <header className="masthead">
          <h1>Password updated</h1>
          <p className="lede">Taking you to sign in&hellip;</p>
        </header>
      </div>
    )
  }

  return (
    <div className="page page--narrow">
      <header className="masthead">
        <p className="eyebrow">Reset password</p>
        <h1>Choose a new password</h1>
      </header>

      <div className="controls controls--stack">
        <label className="field">
          <span>New password</span>
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            placeholder="At least 8 characters"
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </label>

        <label className="field">
          <span>Confirm password</span>
          <input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </label>

        <button className="btn" onClick={submit} disabled={busy}>
          {busy ? 'Working…' : 'Update password'}
        </button>
      </div>

      {error && <p className="notice notice--error">{error}</p>}
    </div>
  )
}

/** Supabase error strings are for developers. These are for students. */
function readable(e) {
  console.error(e)
  const m = String(e?.message ?? '').toLowerCase()
  if (m.includes('password')) return 'Passwords need 8 characters or more.'
  if (m.includes('session') || m.includes('token') || m.includes('expired')) {
    return 'Your reset link has expired. Request a new one from the sign-in page.'
  }
  return 'Something went wrong. Try again.'
}
