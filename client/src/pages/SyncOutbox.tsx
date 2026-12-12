import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/dexie'
import { resolveConflictLocal, runSync } from '../sync/syncEngine'

export default function SyncOutbox() {
  const queue = useLiveQuery(() => db.syncQueue.orderBy('createdAt').reverse().toArray(), [], [])
  const auditLogs = useLiveQuery(() => db.auditLogs.orderBy('timestamp').reverse().limit(30).toArray(), [], [])
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)

  const pendingOrConflict = queue.filter((item) => item.status !== 'synced')

  const handleSyncNow = async () => {
    setSyncing(true)
    setStatusMessage(null)
    try {
      const summary = await runSync()
      if (summary.skippedReason) {
        setStatusMessage(`Sync skipped (${summary.skippedReason}).`)
      } else {
        setStatusMessage(
          `Applied ${summary.applied}, duplicates ${summary.duplicates}, conflicts ${summary.conflicts}.`,
        )
      }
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
          className="min-h-11 px-4 bg-accent text-white text-xs font-mono uppercase tracking-wider rounded-md hover:bg-[#BF3D0B] disabled:opacity-60 cursor-pointer"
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
            <span className="font-mono text-xs text-muted">{pendingOrConflict.length} active</span>
          </div>
          {pendingOrConflict.length === 0 ? (
            <p className="text-sm text-muted py-4">All local mutations synced.</p>
          ) : (
            <ul className="divide-y divide-border">
              {pendingOrConflict.map((item) => (
                <li key={item.idempotencyKey} className="py-3 space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-medium text-ink">
                      {item.mutationType}
                    </span>
                    <span
                      className={`font-mono text-xs uppercase ${
                        item.status === 'conflict' ? 'text-accent' : 'text-muted'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  {item.status === 'conflict' && item.conflictData && (
                    <div className="border border-border bg-paper rounded-md p-3 space-y-2 text-xs font-mono">
                      <p className="text-accent">{item.conflictData.reason}</p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void resolveConflictLocal(item, 'KEEP_LOCAL')}
                          className="min-h-9 px-3 bg-accent text-white rounded-md cursor-pointer"
                        >
                          Keep Local
                        </button>
                        <button
                          type="button"
                          onClick={() => void resolveConflictLocal(item, 'KEEP_SERVER')}
                          className="min-h-9 px-3 bg-surface border border-border text-ink rounded-md cursor-pointer"
                        >
                          Keep Server
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border border-border bg-surface rounded-md p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="font-mono text-xs uppercase tracking-wider text-muted">
              AUDIT LOG
            </span>
            <span className="font-mono text-xs text-muted">{auditLogs.length}</span>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-sm text-muted py-4">No audit events recorded yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {auditLogs.map((log) => (
                <li key={log.id} className="py-3 flex items-start justify-between gap-3 text-sm">
                  <div>
                    <p className="text-ink">{log.summary}</p>
                    <p className="font-mono text-xs text-muted">
                      {log.action} • {new Date(log.timestamp).toLocaleTimeString()}
                    </p>
                  </div>
                  <span className="font-mono text-xs text-muted shrink-0">
                    {log.synced ? 'synced' : 'local'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  )
}
