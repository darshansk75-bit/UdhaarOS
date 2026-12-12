import { useState } from 'react'
import { syncPull, syncPush } from '../lib/api'
import type { AuditLog, SyncMutation } from '../types/contract'

export default function SyncOutbox() {
  const [queue] = useState<SyncMutation[]>([])
  const [auditLogs] = useState<AuditLog[]>([])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)

  const handleSyncNow = async () => {
    setSyncing(true)
    setStatusMessage(null)
    try {
      await syncPush({
        mutations: queue.map(({ status: _s, conflictData: _c, ...rest }) => rest),
        auditLogs: auditLogs.map(({ synced: _s, ...rest }) => rest),
      })
      const pulled = await syncPull()
      setStatusMessage(`Synced at ${pulled.serverTime}`)
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Sync failed.')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <section className="space-y-6">
      <div className="border-b border-border pb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.14em] uppercase text-muted">
            SYNC OUTBOX
          </p>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-ink">
            Pending Mutations &amp; Conflicts
          </h1>
        </div>
        <button
          type="button"
          onClick={handleSyncNow}
          disabled={syncing}
          className="min-h-10 px-4 bg-accent text-white text-xs font-mono uppercase tracking-wider rounded-md hover:bg-[#BF3D0B] disabled:opacity-60 cursor-pointer"
        >
          {syncing ? 'Syncing...' : 'Sync Now'}
        </button>
      </div>

      {statusMessage && (
        <p role="status" className="font-mono text-xs text-muted border border-border bg-surface rounded-md px-4 py-2.5">
          {statusMessage}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-border bg-surface rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              OUTBOX QUEUE
            </span>
            <span className="font-mono text-xs text-muted">{queue.length} pending</span>
          </div>
          <p className="text-sm text-muted py-4">No pending mutations in outbox.</p>
        </div>

        <div className="border border-border bg-surface rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              AUDIT LOG
            </span>
            <span className="font-mono text-xs text-muted">{auditLogs.length}</span>
          </div>
          <p className="text-sm text-muted py-4">No audit events recorded yet.</p>
        </div>
      </div>
    </section>
  )
}
