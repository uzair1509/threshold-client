import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signIn, signUp } from '../lib/supabase'

export default function Auth() {
  const [mode, setMode] = useState('in')       // 'in' | 'up'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [sent, setSent] = useState(false)

  const navigate = useNavigate()
  const isUp = mode === 'up'

  async function submit() {
    setError(null)

    if (!email.trim() || !password) {
      setError('Enter your email and a password.')
      return
    }
    if (isUp && password.length < 8) {
      setError('Use at least 8 characters.')
      return
    }

    setBusy(true)
    try {
      if (isUp) {
        const created = await signUp(email.trim(), password, displayName.trim() || null)
        // With email confirmation off, signUp returns a live session and
        // the student should land straight in onboarding rather than on
        // a page telling them to check an inbox.
        if (created) navigate('/welcome')
        else setSent(true)
      } else {
        await signIn(email.trim(), password)
        navigate('/predictor')
      }
    } catch (e) {
      setError(readable(e.message))
    } finally {
      setBusy(false)
    }
  }

  if (sent) {
    return (
      <div className="page page--narrow">
        <header className="masthead">
          <h1>Check your email</h1>
          <p className="lede">
            We sent a confirmation link to {email}. Open it, then sign in.
          </p>
        </header>
        <button className="btn btn--ghost" onClick={() => { setSent(false); setMode('in') }}>
          Back to sign in
        </button>
      </div>
    )
  }

  return (
    <div className="page page--narrow">
      <header className="masthead">
        <p className="eyebrow">{isUp ? 'New account' : 'Welcome back'}</p>
        <h1>{isUp ? 'Track your marks' : 'Sign in'}</h1>
        <p className="lede">
          An account is only needed for the predictor. Grade boundaries
          stay open to everyone.
        </p>
      </header>

      <div className="controls controls--stack">
        {isUp && (
          <label className="field">
            <span>Name</span>
            <input
              type="text"
              autoComplete="name"
              value={displayName}
              placeholder="What should we call you?"
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </label>
        )}

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </label>

        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete={isUp ? 'new-password' : 'current-password'}
            value={password}
            placeholder={isUp ? 'At least 8 characters' : ''}
            onChange={(e) => setPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </label>

        <button className="btn" onClick={submit} disabled={busy}>
          {busy ? 'Working…' : isUp ? 'Create account' : 'Sign in'}
        </button>
      </div>

      {error && <p className="notice notice--error">{error}</p>}

      <p className="notice">
        {isUp ? 'Already have an account?' : 'No account yet?'}{' '}
        <button
          className="linkish linkish--inline"
          onClick={() => { setMode(isUp ? 'in' : 'up'); setError(null) }}
        >
          {isUp ? 'Sign in' : 'Create one'}
        </button>
      </p>
    </div>
  )
}

/** Supabase error strings are for developers. These are for students. */
function readable(msg = '') {
  const m = msg.toLowerCase()
  if (m.includes('invalid login')) return 'That email and password don’t match.'
  if (m.includes('already registered')) return 'That email already has an account. Sign in instead.'
  if (m.includes('rate limit')) return 'Too many tries. Wait a minute, then try again.'
  if (m.includes('password')) return 'Password needs to be at least 8 characters.'
  return msg
}
