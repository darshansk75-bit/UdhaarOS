import { RefreshCw } from 'lucide-react'
import { useDashboardStats } from '../db/queries'
import { getAuthToken } from '../features/auth/authStore'
import { useAutoSync } from '../sync/useAutoSync'

interface SyncBadgeProps {
  onOpenConflicts: () => void
  onOpenAuth: () => void
}

export default function SyncBadge({ onOpenConflicts, onOpenAuth }: SyncBadgeProps) {
  const { isOnline, isSyncing, triggerSync } = useAutoSync()
  const { pendingSyncCount, conflictCount } = useDashboardStats()
  const hasToken = Boolean(getAuthToken())

  return (
    <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
      <div className="min-h-10 px-3 bg-surface border border-border rounded-md inline-flex items-center gap-2">
        <span
          aria-hidden="true"
          className={`h-2 w-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-400'}`}
        />
        <span className="uppercase tracking-wider text-ink">
          {isOnline ? 'ONLINE' : 'OFFLINE'}
        </span>
      </div>

      <button
        type="button"
        onClick={() => void triggerSync()}
        disabled={isSyncing || !isOnline}
        className="min-h-10 px-3 bg-surface border border-border rounded-md inline-flex items-center gap-2 text-ink hover:border-ink disabled:opacity-60 cursor-pointer"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
        <span className="tabular-nums">{pendingSyncCount} pending</span>
      </button>

      {conflictCount > 0 && (
        <button
          type="button"
          onClick={onOpenConflicts}
          className="min-h-10 px-3 bg-accent text-white rounded-md inline-flex items-center gap-1.5 font-medium tabular-nums cursor-pointer"
        >
          <span>{conflictCount} conflict</span>
        </button>
      )}

      {!hasToken && (
        <button
          type="button"
          onClick={onOpenAuth}
          className="min-h-10 px-3 bg-ink text-paper rounded-md uppercase tracking-wider cursor-pointer"
        >
          Sign in to Sync
        </button>
      )}
    </div>
  )
}
