import { BrowserRouter, NavLink, Navigate, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import { clearLocalSession, getLocalSession } from './lib/localSession'
import { useAutoSync } from './sync/useAutoSync'
import Counter from './pages/Counter'
import Customers from './pages/Customers'
import Inventory from './pages/Inventory'
import Login from './pages/Login'
import SyncOutbox from './pages/SyncOutbox'

function AppShell() {
  const navigate = useNavigate()
  const session = getLocalSession()
  const { isOnline, isSyncing, pendingCount, conflictCount, triggerSync } = useAutoSync()

  if (!session) {
    return <Navigate to="/login" replace />
  }

  const handleSignOut = () => {
    clearLocalSession()
    navigate('/login', { replace: true })
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `min-h-11 px-3 inline-flex items-center text-xs font-mono uppercase tracking-wider rounded-md transition-colors duration-150 ease-out ${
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

        <nav aria-label="Primary" className="flex items-center gap-1 overflow-x-auto">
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
            Sync {pendingCount > 0 ? `(${pendingCount})` : ''}
          </NavLink>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void triggerSync()}
            className="min-h-11 px-3 bg-paper border border-border text-xs font-mono uppercase tracking-wider rounded-md inline-flex items-center gap-2 cursor-pointer"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                conflictCount > 0 ? 'bg-accent' : isOnline ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
            <span>
              {isSyncing
                ? 'Syncing'
                : conflictCount > 0
                  ? `${conflictCount} Conflict`
                  : isOnline
                    ? 'Online'
                    : 'Offline'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="min-h-11 px-3 bg-paper border border-border text-ink text-xs font-mono uppercase tracking-wider rounded-md transition-colors duration-150 ease-out hover:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent cursor-pointer"
          >
            Sign Out
          </button>
        </div>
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
