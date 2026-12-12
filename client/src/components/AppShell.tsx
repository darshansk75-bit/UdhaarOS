import { useState, type ReactNode } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  ClipboardList,
  LayoutDashboard,
  Lock,
  Package,
  Plus,
  Settings,
  Users,
} from 'lucide-react'
import AuthModal from '../features/auth/AuthModal'
import { usePrivacySettings } from '../features/privacy/pinCrypto'
import ConflictDrawer from './ConflictDrawer'
import PinLock from './PinLock'
import SyncBadge from './SyncBadge'

interface AppShellProps {
  children?: ReactNode
  onQuickBill?: () => void
}

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/customers', label: 'Customers', icon: Users, end: false },
  { to: '/inventory', label: 'Inventory', icon: Package, end: false },
  { to: '/audit', label: 'Audit', icon: ClipboardList, end: false },
  { to: '/settings', label: 'Settings', icon: Settings, end: false },
]

export default function AppShell({ children, onQuickBill }: AppShellProps) {
  const { hasPin } = usePrivacySettings()
  const [locked, setLocked] = useState(false)
  const [conflictsOpen, setConflictsOpen] = useState(false)
  const [authOpen, setAuthOpen] = useState(false)

  const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
    `min-h-11 px-3 rounded-md flex items-center gap-3 text-sm font-medium transition-colors duration-150 ease-out ${
      isActive ? 'bg-ink text-paper' : 'text-muted hover:text-ink hover:bg-paper'
    }`

  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `min-h-11 py-1.5 flex flex-col items-center justify-center gap-1 text-[11px] font-mono transition-colors duration-150 ease-out ${
      isActive ? 'text-accent font-semibold' : 'text-muted'
    }`

  return (
    <div className="min-h-dvh bg-paper text-ink flex">
      <aside className="hidden lg:flex lg:flex-col lg:w-56 shrink-0 border-r border-border bg-surface">
        <div className="h-16 px-5 border-b border-border flex items-center">
          <span className="font-mono text-xs font-semibold tracking-[0.16em] uppercase text-ink">
            UDHAAR OS
          </span>
        </div>
        <nav aria-label="Primary sidebar" className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={sidebarLinkClass}>
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="min-h-16 px-4 sm:px-6 border-b border-border bg-surface flex flex-wrap items-center justify-between gap-3 py-2">
          <span className="lg:hidden font-mono text-xs font-semibold tracking-[0.16em] uppercase text-ink">
            UDHAAR OS
          </span>

          <SyncBadge
            onOpenConflicts={() => setConflictsOpen(true)}
            onOpenAuth={() => setAuthOpen(true)}
          />

          <div className="flex items-center gap-2 ml-auto">
            {hasPin && (
              <button
                type="button"
                onClick={() => setLocked(true)}
                aria-label="Lock counter"
                className="min-h-10 px-3 bg-paper border border-border rounded-md inline-flex items-center gap-1.5 text-xs font-mono uppercase text-ink hover:border-ink cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Lock</span>
              </button>
            )}

            {onQuickBill && (
              <button
                type="button"
                onClick={onQuickBill}
                className="min-h-10 px-4 bg-accent text-white rounded-md inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider hover:bg-[#BF3D0B] cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Quick Bill</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-20 lg:pb-6">
          {children ?? <Outlet />}
        </main>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-surface grid grid-cols-5"
      >
        {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={mobileLinkClass}>
            <Icon className="h-4 w-4" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <ConflictDrawer open={conflictsOpen} onClose={() => setConflictsOpen(false)} />
      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
      <PinLock locked={locked} onUnlock={() => setLocked(false)} />
    </div>
  )
}
