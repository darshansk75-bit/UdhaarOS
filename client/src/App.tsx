import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { clearLocalSession, getLocalSession } from './lib/localSession'
import Login from './pages/Login'

function CounterPlaceholder() {
  const navigate = useNavigate()
  const session = getLocalSession()

  if (!session) {
    return <Navigate to="/login" replace />
  }

  const handleSignOut = () => {
    clearLocalSession()
    navigate('/login', { replace: true })
  }

  return (
    <main className="min-h-dvh bg-paper text-ink flex flex-col justify-between p-6 sm:p-10">
      <header className="flex items-center justify-between border-b border-border pb-4">
        <span className="font-mono text-xs font-semibold tracking-[0.16em] uppercase">
          UDHAAR OS
        </span>
        <button
          type="button"
          onClick={handleSignOut}
          className="min-h-10 px-4 bg-surface border border-border text-ink text-xs font-mono uppercase tracking-wider rounded-md transition-colors duration-150 ease-out hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
        >
          Lock / Sign Out
        </button>
      </header>

      <section className="my-auto max-w-lg border border-border bg-surface rounded-md p-6 space-y-4">
        <p className="font-mono text-[11px] tracking-[0.14em] uppercase text-muted">
          ACTIVE COUNTER
        </p>
        <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
          {session.shopName}
        </h1>
        <p className="font-mono text-sm text-muted tabular-nums">
          UPI: {session.upiId}
        </p>
      </section>

      <footer className="border-t border-border pt-4 font-mono text-[11px] tracking-[0.12em] uppercase text-muted">
        LOCAL SESSION ACTIVE
      </footer>
    </main>
  )
}

function LoginRoute() {
  const session = getLocalSession()
  if (session) {
    return <Navigate to="/" replace />
  }
  return <Login />
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginRoute />} />
        <Route path="/" element={<CounterPlaceholder />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
