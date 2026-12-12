import { useCallback, useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db/dexie'
import { runSync } from './syncEngine'

export function useAutoSync() {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  )
  const [isSyncing, setIsSyncing] = useState(false)
  const [lastSyncError, setLastSyncError] = useState<string | null>(null)

  const pendingCount = useLiveQuery(
    () => db.syncQueue.where('status').equals('pending').count(),
    [],
    0,
  )
  const conflictCount = useLiveQuery(
    () => db.syncQueue.where('status').equals('conflict').count(),
    [],
    0,
  )

  const triggerSync = useCallback(async () => {
    setIsSyncing(true)
    setLastSyncError(null)
    try {
      await runSync()
    } catch (err) {
      setLastSyncError(err instanceof Error ? err.message : 'Sync failed.')
    } finally {
      setIsSyncing(false)
    }
  }, [])

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true)
      void triggerSync()
    }
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [triggerSync])

  return {
    isOnline,
    isSyncing,
    lastSyncError,
    pendingCount,
    conflictCount,
    triggerSync,
  }
}
