import { useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { signIn, signUp, sb } from '../lib/supabase'
import { reconcileGuestPicks, reconcileGuestTargets } from '../lib/queries'
import { trackEvent } from '../lib/analytics'

const SIGNIN_INTENT = {
  '/predictor': 'log your marks',
  '/timetable': 'see your exam dates',
  '/subjects': 'choose your subjects',
  '/overall': 'see your grade',
  '/welcome': 'finish setting up',
}

export default function Auth() {
  const [mode, setMode] = useState('in')       // 'in' | 'up'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [sent, setSent] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  const navigate = useNavigate()
  const location = useLocation()
  const from = location.state?.from
  const intent = SIGNIN_INTENT[from?.pathname]
  const isUp = mode === 'up'

  async function submit() {
    setError(null)

    if (!email.trim() || !password) {
      setError('Email and password, please.')
      return
    }
    if (isUp && password.length < 8) {
      setError('Make it at least 8 characters.')
      return
    }

    setBusy(true)
    try {
      if (isUp) {
        trackEvent('signup_started')
        const { user, session } = await signUp(email.trim(), password, displayName.trim() || null)
        // Email confirmation is required on this project — signUp() always
        // returns a user record, but session is null until they click the
        // emailed link. Check session, not user, or an unconfirmed visitor
        // gets sent straight to onboarding with no session and dead-ends.
        trackEvent('signup_completed', { confirmed: !!session })
        if (session) {
          await reconcileGuestPicks(user.id).catch((e) => console.warn('[threshold] guest-picks reconcile failed', e))
          await reconcileGuestTargets(user.id).catch((e) => console.warn('[threshold] guest-targets reconcile failed', e))
          navigate('/welcome')
        } else setSent(true)
      } else {
        const u = await signIn(email.trim(), password)
        // Fold in any papers ticked or targets set while logged out
        // before the destination page tries to read them.
        await reconcileGuestPicks(u?.id).catch((e) => console.warn('[threshold] guest-picks reconcile failed', e))
        await reconcileGuestTargets(u?.id).catch((e) => console.warn('[threshold] guest-targets reconcile failed', e))
        navigate(from ?? '/predictor', { replace: true })
      }
    } catch (e) {
      setError(readable(e))
    } finally {
      setBusy(false)
    }
  }

  async function forgotPassword() {
    setError(null)
    if (!email.trim()) {
      setError('Enter your email first.')
      return
    }
    setBusy(true)
    try {
      await sb.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      })
    } catch (e) {
      // Never let a failure here (rate limit, network, whatever) leak
      // whether this address has an account — same confirmation either
      // way. Log for debugging only.
      console.warn('[threshold] reset-password request failed', e)
    } finally {
      setBusy(false)
    }
    // resetPasswordForEmail succeeds identically for an unknown address,
    // by design — showing anything else would let an attacker enumerate
    // accounts by trying emails here.
    setResetSent(true)
  }

  if (resetSent) {
    return (
      <div className="page page--narrow">
        <header className="masthead">
          <p className="eyebrow">Welcome back</p>
          <h1>Reset your password</h1>
        </header>
        <p className="notice notice--error">
          If an account exists for this email, we&rsquo;ve sent a reset link.
        </p>
        <button className="btn btn--ghost" onClick={() => setResetSent(false)}>
          Back to sign in
        </button>
      </div>
    )
  }

  if (sent) {
    return (
      <div className="page page--narrow">
        <header className="masthead">
          <h1>Check your email</h1>
          <p className="lede">
            Confirmation link sent to {email}. Click it, then come back and sign in.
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
        <h1>{isUp ? 'Start tracking' : 'Sign in'}</h1>
        <p className="lede">
          Only needed if you want Threshold to remember your marks.
          Boundaries stay free for everyone either way.
        </p>
      </header>

      {intent && <p className="notice">Sign in to {intent}.</p>}

      <div className="controls controls--stack">
        {isUp && (
          <label className="field">
            <span>Name</span>
            <input
              type="text"
              autoComplete="name"
              value={displayName}
              placeholder="First name is fine"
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

        {!isUp && (
          <button
            className="linkish linkish--inline"
            onClick={forgotPassword}
            disabled={busy}
          >
            Forgot password?
          </button>
        )}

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
function readable(e) {
  console.error(e)
  const m = String(e?.message ?? '').toLowerCase()
  if (m.includes('invalid login')) return 'That combination doesn’t work. Try again.'
  if (m.includes('already registered')) return 'You already have an account. Sign in instead.'
  if (m.includes('rate limit')) return 'Too many attempts. Give it a minute.'
  if (m.includes('password')) return 'Passwords need 8 characters or more.'
  return 'Something went wrong. Try again.'
}

