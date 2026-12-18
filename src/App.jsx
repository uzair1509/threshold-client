import { useEffect, useState } from 'react'
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
  useLocation,
} from 'react-router-dom'
import { onAuthChange, getUser, signOut } from './lib/supabase'
import { reconcileGuestPicks, reconcileGuestTargets } from './lib/queries'
import { captureUtm, trackEvent } from './lib/analytics'
import Boundaries from './pages/Boundaries'
import Auth from './pages/Auth'
import ResetPassword from './pages/ResetPassword'
import Subjects from './pages/Subjects'
import Predictor from './pages/Predictor'
import Overall from './pages/Overall'
import Welcome from './pages/Welcome'
import Home from './pages/Home'
import Timetable from './pages/Timetable'
import './styles.css'

/** Fires page_view on the initial load and every client-side route change. */
function PageViewTracker() {
  const location = useLocation()
  useEffect(() => {
    trackEvent('page_view', { path: location.pathname })
  }, [location.pathname])
  return null
}

function Placeholder({ title, body }) {
  return (
    <div className="page">
      <header className="masthead">
        <h1>{title}</h1>
        <p className="lede">{body}</p>
      </header>
    </div>
  )
}

/** Anything user-scoped needs a session; RLS would reject it anyway. */
function RequireAuth({ user, ready, children }) {
  const location = useLocation()
  const [slow, setSlow] = useState(false)

  // The session check is raced against an 8s timeout in App, so this
  // screen always ends. Between "quick" and "ended" a student on a bad
  // connection otherwise sees an unchanging line of text, so after a few
  // seconds say so and offer a reload.
  useEffect(() => {
    if (ready) return undefined
    const t = setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(t)
  }, [ready])

  if (!ready) {
    return (
      <div className="page">
        <p className="notice">Checking your session&hellip;</p>
        {slow && (
          <p className="notice">
            This is taking longer than usual.{' '}
            <button type="button" className="linkish" onClick={() => window.location.reload()}>
              Reload the page
            </button>
          </p>
        )}
      </div>
    )
  }
  if (!user) return <Navigate to="/auth" replace state={{ from: location }} />
  return children
}

export default function App() {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [syncNotice, setSyncNotice] = useState(null)

  useEffect(() => {
    captureUtm()
  }, [])

  useEffect(() => {
    // A visitor who ticked papers on /welcome or /subjects while logged
    // out has them in localStorage; fold them into the account the first
    // time we see a session. Idempotent — clears the local copy itself.
    const handle = (u) => {
      setUser(u)
      setReady(true)
      if (u) {
        reconcileGuestPicks(u.id).catch((e) => {
          console.warn('[threshold] guest-picks reconcile failed, will retry on next auth event', e)
          // The picks are still in localStorage; tell the student rather
          // than letting their onboarding choices quietly not arrive.
          if (e?.code === 'GUEST_PICKS_NOT_SAVED') {
            setSyncNotice(
              "We couldn't save the subjects you picked before signing in. " +
              'They are still on this device; open Subjects and save them again.',
            )
          }
        })
        reconcileGuestTargets(u.id).catch((e) =>
          console.warn('[threshold] guest-targets reconcile failed, will retry on next auth event', e),
        )
      }
    }
    // onAuthChange doesn't fire for an already-restored session on some
    // versions, so read the current user once on mount as well. Race it
    // against a timeout so a hung network call can't leave every gated
    // route stuck on "Checking your session…" forever — fall through to
    // logged-out (which routes to /auth) and let onAuthChange correct it
    // if a session does turn up.
    Promise.race([
      getUser(),
      new Promise((resolve) => setTimeout(() => resolve(null), 8000)),
    ]).then(handle)
    const off = onAuthChange(handle)
    return () => { if (typeof off === 'function') off() }
  }, [])

  return (
    <BrowserRouter>
      <PageViewTracker />
      <div className="shell">
        <nav className="nav">
          <NavLink to="/" end className="wordmark" onClick={() => setMenuOpen(false)}>
            <svg className="wordmark__logo" viewBox="0 0 64 64" aria-hidden="true">
              <rect x="6" y="40" width="52" height="11" rx="2" fill="#F5D13F" stroke="#08201A" strokeWidth="3"/>
              <rect x="6" y="26" width="52" height="11" rx="2" fill="#A8D8EC" stroke="#08201A" strokeWidth="3"/>
              <rect x="6" y="12" width="52" height="11" rx="2" fill="#FF5C39" stroke="#08201A" strokeWidth="3"/>
            </svg>
            <span>Thres<i>hold</i></span>
          </NavLink>
          <button
            className="nav__toggle"
            aria-expanded={menuOpen}
            aria-label="Menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? 'Close' : 'Menu'}
          </button>
          <div
            className={`nav__links ${menuOpen ? 'is-open' : ''}`}
            onClick={(e) => { if (e.target.closest('a, button')) setMenuOpen(false) }}
          >
            <NavLink to="/boundaries">Boundaries</NavLink>
            <NavLink to="/subjects">Subjects</NavLink>
            <NavLink to="/predictor" className={user ? undefined : 'locked'}>My marks</NavLink>
            <NavLink to="/timetable" className={user ? undefined : 'locked'}>Exam dates</NavLink>
            <NavLink to="/overall" className={user ? undefined : 'locked'}>My grade</NavLink>
            {user ? (
              <button className="linkish linkish--out" onClick={() => signOut()}>Sign out</button>
            ) : (
              <NavLink to="/auth">Sign in</NavLink>
            )}
          </div>
        </nav>

        {syncNotice && (
          <p className="notice notice--error" role="alert">
            {syncNotice}{' '}
            <button type="button" className="linkish" onClick={() => setSyncNotice(null)}>
              Dismiss
            </button>
          </p>
        )}

        <main>
          <Routes>
            <Route path="/" element={<Home user={user} />} />
            <Route path="/boundaries/:code?" element={<Boundaries />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            {/* Onboarding step 1 is open to logged-out visitors — picks are
                held locally and reconciled on sign-in (see Subjects/Welcome). */}
            <Route path="/subjects" element={<Subjects user={user} />} />
            <Route
              path="/predictor"
              element={
                <RequireAuth user={user} ready={ready}>
                  <Predictor user={user} />
                </RequireAuth>
              }
            />
            <Route path="/welcome" element={<Welcome user={user} />} />
            <Route
              path="/timetable"
              element={
                <RequireAuth user={user} ready={ready}>
                  <Timetable user={user} />
                </RequireAuth>
              }
            />
            <Route
              path="/overall"
              element={
                <RequireAuth user={user} ready={ready}>
                  <Overall user={user} />
                </RequireAuth>
              }
            />
            <Route
              path="*"
              element={
                <Placeholder
                  title="Nothing here"
                  body="That page doesn't exist. Try Boundaries."
                />
              }
            />
          </Routes>
        </main>

        <footer className="foot">
          <p>
            Free for every Cambridge International student. Threshold is a
            non-profit project and isn&rsquo;t affiliated with Cambridge.
          </p>
        </footer>
      </div>
    </BrowserRouter>
  )
}

