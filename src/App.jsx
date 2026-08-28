import { useEffect, useState } from 'react'
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
} from 'react-router-dom'
import { onAuthChange, getUser, signOut } from './lib/supabase'
import Boundaries from './pages/Boundaries'
import Auth from './pages/Auth'
import Subjects from './pages/Subjects'
import Predictor from './pages/Predictor'
import Overall from './pages/Overall'
import Welcome from './pages/Welcome'
import Home from './pages/Home'
import Papers from './pages/Papers'
import Timetable from './pages/Timetable'
import './styles.css'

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
  if (!ready) return <div className="page"><p className="notice">&hellip;</p></div>
  if (!user) return <Navigate to="/auth" replace />
  return children
}

export default function App() {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    // onAuthChange doesn't fire for an already-restored session on some
    // versions, so read the current user once on mount as well.
    getUser().then((u) => { setUser(u); setReady(true) })
    const off = onAuthChange((u) => { setUser(u); setReady(true) })
    return () => { if (typeof off === 'function') off() }
  }, [])

  return (
    <BrowserRouter>
      <div className="shell">
        <nav className="nav">
          <NavLink to="/" className="wordmark" onClick={() => setMenuOpen(false)}>
            <svg className="wordmark__logo" viewBox="0 0 64 64" aria-hidden="true">
              <rect x="6" y="40" width="52" height="11" rx="2" fill="#F5D13F" stroke="#08201A" strokeWidth="3"/>
              <rect x="6" y="26" width="52" height="11" rx="2" fill="#A8D8EC" stroke="#08201A" strokeWidth="3"/>
              <rect x="6" y="12" width="52" height="11" rx="2" fill="#FF5C39" stroke="#08201A" strokeWidth="3"/>
            </svg>
            <span>Thresh<i>old</i></span>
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
            onClick={() => setMenuOpen(false)}
          >
            <NavLink to="/boundaries">Boundaries</NavLink>
            <NavLink to="/papers">Papers</NavLink>
            <NavLink to="/subjects" className={user ? undefined : 'locked'}>My papers</NavLink>
            <NavLink to="/predictor">Predictor</NavLink>
            <NavLink to="/timetable" className={user ? undefined : 'locked'}>Timetable</NavLink>
            <NavLink to="/overall" className={user ? undefined : 'locked'}>A*</NavLink>
            {user ? (
              <button className="linkish linkish--out" onClick={() => signOut()}>Sign out</button>
            ) : (
              <NavLink to="/auth">Sign in</NavLink>
            )}
          </div>
        </nav>

        <main>
          <Routes>
            <Route path="/" element={<Home user={user} />} />
            <Route path="/boundaries" element={<Boundaries />} />
            <Route path="/papers" element={<Papers />} />
            <Route path="/auth" element={<Auth />} />
            <Route
              path="/subjects"
              element={
                <RequireAuth user={user} ready={ready}>
                  <Subjects user={user} />
                </RequireAuth>
              }
            />
            <Route
              path="/predictor"
              element={
                <RequireAuth user={user} ready={ready}>
                  <Predictor user={user} />
                </RequireAuth>
              }
            />
            <Route
              path="/welcome"
              element={
                <RequireAuth user={user} ready={ready}>
                  <Welcome user={user} />
                </RequireAuth>
              }
            />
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
                  <Overall />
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

