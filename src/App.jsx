import { useEffect, useState } from 'react'
import {
  BrowserRouter,
  Routes,
  Route,
  NavLink,
  Navigate,
} from 'react-router-dom'
import { onAuthChange, signOut } from './lib/supabase'
import Boundaries from './pages/Boundaries'
import './styles.css'

function Shell({ children }) {
  const [session, setSession] = useState(null)

  useEffect(() => {
    // onAuthChange already exists in supabase.js. If it returns an
    // unsubscribe fn, this cleans up; if not, the optional call is a no-op.
    const off = onAuthChange(setSession)
    return () => { if (typeof off === 'function') off() }
  }, [])

  return (
    <div className="shell">
      <nav className="nav">
        <NavLink to="/boundaries" className="wordmark">Threshold</NavLink>
        <div className="nav__links">
          <NavLink to="/boundaries">Boundaries</NavLink>
          <NavLink to="/predictor">Predictor</NavLink>
          {session ? (
            <button className="linkish" onClick={() => signOut()}>Sign out</button>
          ) : (
            <NavLink to="/auth">Sign in</NavLink>
          )}
        </div>
      </nav>

      <main>{children}</main>

      <footer className="foot">
        <p>
          Free for every Cambridge International student. Threshold is a
          non-profit project and isn’t affiliated with Cambridge.
        </p>
      </footer>
    </div>
  )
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

export default function App() {
  return (
    <BrowserRouter>
      <Shell>
        <Routes>
          <Route path="/" element={<Navigate to="/boundaries" replace />} />
          <Route path="/boundaries" element={<Boundaries />} />
          <Route
            path="/predictor"
            element={
              <Placeholder
                title="Predictor"
                body="Log your past-paper marks and see what they'd have earned across every real session. Not built yet."
              />
            }
          />
          <Route
            path="/auth"
            element={
              <Placeholder
                title="Sign in"
                body="Accounts are only needed for the predictor. Boundaries stay open to everyone."
              />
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
      </Shell>
    </BrowserRouter>
  )
}
