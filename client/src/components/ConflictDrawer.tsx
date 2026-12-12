import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { X } from 'lucide-react'
import { db } from '../db/dexie'
import { resolveConflict } from '../sync/engine'
import type { SyncMutation } from '../types/contract'

interface ConflictDrawerProps {
  open: boolean
  onClose: () => void
}

export default function ConflictDrawer({ open, onClose }: ConflictDrawerProps) {
  const conflicts = useLiveQuery(
    () => db.syncQueue.where('status').equals('conflict').toArray(),
    [],
    [],
  )
  const [resolvingKey, setResolvingKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const handleResolve = async (
    mutation: SyncMutation,
    resolution: 'KEEP_LOCAL' | 'KEEP_SERVER',
  ) => {
    setError(null)
    setResolvingKey(mutation.idempotencyKey)
    try {
      await resolveConflict(mutation, resolution)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve conflict.')
    } finally {
      setResolvingKey(null)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Conflict resolution drawer"
      className="fixed inset-0 z-50 flex justify-end bg-ink/40"
    >
      <div className="w-full max-w-xl h-full bg-paper border-l border-border flex flex-col">
        <header className="px-5 py-4 bg-surface border-b border-border flex items-center justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
              SYNC CONFLICTS
            </p>
            <h2 className="text-lg font-semibold tracking-[-0.02em] text-ink">
              Resolve Version Mismatches ({conflicts.length})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="min-h-10 min-w-10 inline-flex items-center justify-center border border-border bg-paper rounded-md text-ink hover:border-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <p role="alert" className="text-xs text-accent border border-border bg-surface p-3 rounded-md">
              {error}
            </p>
          )}

          {conflicts.length === 0 ? (
            <div className="border border-border bg-surface rounded-md p-6 text-sm text-muted">
              No active sync conflicts.
            </div>
          ) : (
            conflicts.map((mutation) => {
              const localSnapshot = mutation.conflictData?.localSnapshot ?? mutation.payload
              const serverSnapshot = mutation.conflictData?.serverSnapshot ?? {}
              const serverVersion = mutation.conflictData?.serverVersion ?? 1
              const keys = Array.from(
                new Set([...Object.keys(localSnapshot), ...Object.keys(serverSnapshot)]),
              ).filter((key) => key !== 'id' && key !== 'updatedAt')
              const busy = resolvingKey === mutation.idempotencyKey

              return (
                <article
                  key={mutation.idempotencyKey}
                  className="border border-border bg-surface rounded-md overflow-hidden"
                >
                  <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2 bg-paper">
                    <span className="font-mono text-xs font-semibold uppercase text-ink">
                      {mutation.entityType} • {mutation.mutationType}
                    </span>
                    <span className="font-mono text-xs text-accent tabular-nums">
                      base v{mutation.baseVersion} vs server v{serverVersion}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left font-mono text-xs tabular-nums">
                      <thead>
                        <tr className="border-b border-border text-muted">
                          <th className="px-4 py-2 font-medium">Field</th>
                          <th className="px-4 py-2 font-medium">Your Offline Edit</th>
                          <th className="px-4 py-2 font-medium">Server Record</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {keys.map((key) => {
                          const localVal = String(localSnapshot[key] ?? '—')
                          const serverVal = String(serverSnapshot[key] ?? '—')
                          const differs = localVal !== serverVal
                          return (
                            <tr key={key}>
                              <td className="px-4 py-2 text-muted">{key}</td>
                              <td
                                className={`px-4 py-2 ${
                                  differs ? 'text-accent font-semibold' : 'text-ink'
                                }`}
                              >
                                {localVal}
                              </td>
                              <td
                                className={`px-4 py-2 ${
                                  differs ? 'text-ink font-semibold' : 'text-muted'
                                }`}
                              >
                                {serverVal}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="px-4 py-3 border-t border-border flex flex-wrap gap-2 justify-end bg-paper">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResolve(mutation, 'KEEP_SERVER')}
                      className="min-h-11 px-4 bg-surface border border-border text-ink text-xs font-mono uppercase tracking-wider rounded-md hover:border-ink disabled:opacity-60 cursor-pointer"
                    >
                      Keep Server
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResolve(mutation, 'KEEP_LOCAL')}
                      className="min-h-11 px-4 bg-accent text-white text-xs font-mono uppercase tracking-wider rounded-md hover:bg-[#BF3D0B] disabled:opacity-60 cursor-pointer"
                    >
                      Keep Local
                    </button>
                  </div>
                </article>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
