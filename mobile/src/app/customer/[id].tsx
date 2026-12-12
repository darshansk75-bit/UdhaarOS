import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useLocalSearchParams, useRouter } from 'expo-router'
import ReminderModal from '@/components/ReminderModal'
import { getCustomerDetail, useDbTick } from '@/db/queries'
import { formatINR, formatTime } from '@/lib/format'
import type { Customer, LedgerEntry } from '@/types/contract'

export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const tick = useDbTick()
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [entries, setEntries] = useState<LedgerEntry[]>([])
  const [reminderOpen, setReminderOpen] = useState(false)

  useEffect(() => {
    if (!id) return
    void getCustomerDetail(id).then((detail) => {
      setCustomer(detail.customer)
      setEntries(detail.entries)
    })
  }, [id, tick])

  if (!customer) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.backBtn}>
            <Text style={styles.backText}>BACK</Text>
          </Pressable>
          <Text style={styles.title}>Customer not found</Text>
        </View>
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>BACK</Text>
        </Pressable>
        <Text style={styles.title}>{customer.name}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.summaryCard}>
          <Text style={styles.label}>OUTSTANDING BALANCE</Text>
          <Text style={styles.balance}>{formatINR(customer.balance)}</Text>
          <Text style={styles.meta}>
            {customer.phone} • Limit {formatINR(customer.creditLimit)}
          </Text>
          <Pressable onPress={() => setReminderOpen(true)} style={styles.reminderBtn}>
            <Text style={styles.reminderText}>SEND UPI REMINDER</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionLabel}>LEDGER TIMELINE ({entries.length})</Text>
        {entries.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.meta}>No transactions recorded yet.</Text>
          </View>
        ) : (
          entries.map((entry) => (
            <View key={entry.id} style={styles.entryCard}>
              <View style={styles.rowBetween}>
                <Text style={styles.entryType}>{entry.type}</Text>
                <Text style={styles.entryAmount}>
                  {entry.type === 'CREDIT_SALE' ? '+' : '-'}
                  {formatINR(entry.amount)}
                </Text>
              </View>
              <Text style={styles.meta}>
                {formatTime(entry.createdAt)} • {entry.syncStatus}
              </Text>
              {entry.note ? <Text style={styles.note}>{entry.note}</Text> : null}
            </View>
          ))
        )}
      </ScrollView>

      <ReminderModal
        visible={reminderOpen}
        onClose={() => setReminderOpen(false)}
        customer={customer}
        recentSales={entries}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E5E2DA',
  },
  backBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  backText: { fontSize: 12, fontWeight: '700', color: '#141413' },
  title: { fontSize: 17, fontWeight: '700', color: '#141413' },
  body: { padding: 16, gap: 12 },
  summaryCard: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    gap: 8,
  },
  label: { fontSize: 11, fontWeight: '700', color: '#6B675E', letterSpacing: 1 },
  balance: { fontSize: 28, fontWeight: '700', color: '#141413', fontVariant: ['tabular-nums'] },
  meta: { fontSize: 12, color: '#6B675E', fontVariant: ['tabular-nums'] },
  reminderBtn: {
    minHeight: 48,
    marginTop: 6,
    backgroundColor: '#D9480F',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  reminderText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  sectionLabel: { fontSize: 11, fontWeight: '700', color: '#6B675E', letterSpacing: 1 },
  emptyCard: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  entryCard: {
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    gap: 4,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  entryType: { fontSize: 12, fontWeight: '700', color: '#141413' },
  entryAmount: { fontSize: 15, fontWeight: '700', color: '#141413', fontVariant: ['tabular-nums'] },
  note: { fontSize: 13, color: '#141413', marginTop: 2 },
})
