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
import Auth from './pages/Auth'
import './styles.css'

function Shell({ children }) {
  const [user, setUser] = useState(null)

  useEffect(() => {
    const off = onAuthChange(setUser)
    return () => { if (typeof off === 'function') off() }
  }, [])

  return (
    <div className="shell">
      <nav className="nav">
        <NavLink to="/boundaries" className="wordmark">Threshold</NavLink>
        <div className="nav__links">
          <NavLink to="/boundaries">Boundaries</NavLink>
          <NavLink to="/predictor">Predictor</NavLink>
          {user ? (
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
          <Route path="/auth" element={<Auth />} />
          <Route
            path="/predictor"
            element={
              <Placeholder
                title="Predictor"
                body="Pick your subjects, log your past-paper marks, and see what they'd have earned across every real session. Not built yet."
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
