import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { getAuditLogs, useDbTick } from '@/db/queries'
import { formatTime } from '@/lib/format'
import type { AuditAction, AuditLog } from '@/types/contract'

const FILTERS: Array<{ label: string; value: AuditAction | 'ALL' }> = [
  { label: 'All', value: 'ALL' },
  { label: 'Sales', value: 'CREDIT_SALE' },
  { label: 'Cash', value: 'CASH_PAYMENT' },
  { label: 'Stock', value: 'STOCK_ADJUST' },
  { label: 'Sync', value: 'SYNC_PUSH' },
  { label: 'Conflicts', value: 'CONFLICT_DETECTED' },
]

export default function AuditScreen() {
  const tick = useDbTick()
  const [filter, setFilter] = useState<AuditAction | 'ALL'>('ALL')
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    void getAuditLogs(filter).then(setLogs)
  }, [filter, tick])

  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar}>
        {FILTERS.map((item) => {
          const active = filter === item.value
          return (
            <Pressable
              key={item.value}
              onPress={() => setFilter(item.value)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          )
        })}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.list}>
        {logs.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No audit events recorded.</Text>
          </View>
        ) : (
          logs.map((log) => {
            const expanded = expandedId === log.id
            return (
              <Pressable
                key={log.id}
                onPress={() => setExpandedId(expanded ? null : log.id)}
                style={styles.card}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.actionTag}>{log.action}</Text>
                  <Text style={styles.syncTag}>{log.synced ? 'SYNCED' : 'LOCAL'}</Text>
                </View>
                <Text style={styles.summary}>{log.summary}</Text>
                <Text style={styles.timestamp}>{formatTime(log.timestamp)}</Text>

                {expanded && (log.before || log.after) && (
                  <View style={styles.diffBox}>
                    {log.before && (
                      <Text style={styles.diffText}>
                        Before: {JSON.stringify(log.before)}
                      </Text>
                    )}
                    {log.after && (
                      <Text style={styles.diffText}>After: {JSON.stringify(log.after)}</Text>
                    )}
                  </View>
                )}
              </Pressable>
            )
          })
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  filterBar: {
    flexGrow: 0,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E5E2DA',
  },
  pill: {
    minHeight: 38,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    marginRight: 8,
  },
  pillActive: { backgroundColor: '#141413', borderColor: '#141413' },
  pillText: { fontSize: 12, fontWeight: '600', color: '#6B675E' },
  pillTextActive: { color: '#F7F6F2' },
  list: { padding: 16, gap: 10 },
  emptyCard: {
    padding: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  emptyText: { fontSize: 14, color: '#6B675E' },
  card: {
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    gap: 4,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actionTag: { fontSize: 11, fontWeight: '700', color: '#D9480F' },
  syncTag: { fontSize: 11, fontWeight: '600', color: '#6B675E' },
  summary: { fontSize: 14, fontWeight: '600', color: '#141413' },
  timestamp: { fontSize: 11, color: '#6B675E', fontVariant: ['tabular-nums'] },
  diffBox: {
    marginTop: 8,
    padding: 10,
    backgroundColor: '#F7F6F2',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 4,
    gap: 4,
  },
  diffText: { fontSize: 11, color: '#141413' },
})
