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
          <NavLink to="/boundaries" className="wordmark">Threshold</NavLink>
          <div className="nav__links">
            <NavLink to="/boundaries">Boundaries</NavLink>
            {user && <NavLink to="/subjects">My papers</NavLink>}
            <NavLink to="/predictor">Predictor</NavLink>
            {user ? (
              <button className="linkish" onClick={() => signOut()}>Sign out</button>
            ) : (
              <NavLink to="/auth">Sign in</NavLink>
            )}
          </div>
        </nav>

        <main>
          <Routes>
            <Route path="/" element={<Navigate to="/boundaries" replace />} />
            <Route path="/boundaries" element={<Boundaries />} />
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
