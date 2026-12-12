import { BrowserRouter, NavLink, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import { clearLocalSession, getLocalSession } from './lib/localSession'
import Counter from './pages/Counter'
import Customers from './pages/Customers'
import Inventory from './pages/Inventory'
import Login from './pages/Login'
import SyncOutbox from './pages/SyncOutbox'

function AppShell() {
  const navigate = useNavigate()
  const session = getLocalSession()

  if (!session) {
    return <Navigate to="/login" replace />
  }

  const handleSignOut = () => {
    clearLocalSession()
    navigate('/login', { replace: true })
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `min-h-10 px-3 inline-flex items-center text-xs font-mono uppercase tracking-wider rounded-md transition-colors duration-150 ease-out ${
      isActive ? 'bg-ink text-paper' : 'text-muted hover:text-ink'
    }`

  return (
    <div className="min-h-dvh bg-paper text-ink flex flex-col">
      <header className="border-b border-border bg-surface px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <span className="font-mono text-xs font-semibold tracking-[0.16em] uppercase">
            UDHAAR OS
          </span>
          <span className="hidden sm:inline font-mono text-xs text-muted">
            {session.shopName}
          </span>
        </div>

        <nav aria-label="Primary" className="flex items-center gap-1">
          <NavLink to="/" end className={navLinkClass}>
            Counter
          </NavLink>
          <NavLink to="/customers" className={navLinkClass}>
            Customers
          </NavLink>
          <NavLink to="/inventory" className={navLinkClass}>
            Inventory
          </NavLink>
          <NavLink to="/sync" className={navLinkClass}>
            Sync
          </NavLink>
        </nav>

        <button
          type="button"
          onClick={handleSignOut}
          className="min-h-10 px-3 bg-paper border border-border text-ink text-xs font-mono uppercase tracking-wider rounded-md transition-colors duration-150 ease-out hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
        >
          Lock / Sign Out
        </button>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6">
        <Outlet />
      </main>
    </div>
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
        <Route element={<AppShell />}>
          <Route path="/" element={<Counter />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/sync" element={<SyncOutbox />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
