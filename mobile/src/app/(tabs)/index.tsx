import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import QuickBillModal from '@/components/QuickBillModal'
import { adjustStock } from '@/db/mutations'
import { getDashboardStats, useDbTick, type DashboardStats } from '@/db/queries'
import { seedSampleKiranaStore } from '@/db/seed'
import { formatINR } from '@/lib/format'

const INITIAL_STATS: DashboardStats = {
  totalReceivable: 0,
  todayCredit: 0,
  todayCash: 0,
  monthCredit: 0,
  monthCash: 0,
  lowStockProducts: [],
  pendingSyncCount: 0,
  conflictCount: 0,
}

export default function CounterScreen() {
  const tick = useDbTick()
  const [stats, setStats] = useState<DashboardStats>(INITIAL_STATS)
  const [quickBillOpen, setQuickBillOpen] = useState(false)

  useEffect(() => {
    void getDashboardStats().then(setStats)
  }, [tick])

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.heroCard}>
          <Text style={styles.eyebrow}>TOTAL RECEIVABLE</Text>
          <Text style={styles.heroAmount}>{formatINR(stats.totalReceivable)}</Text>
          <View style={styles.rowSplit}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>TODAY UDHAAR</Text>
              <Text style={styles.statValue}>{formatINR(stats.todayCredit)}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>TODAY CASH</Text>
              <Text style={styles.statValue}>{formatINR(stats.todayCash)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.actionRow}>
          <Pressable onPress={() => setQuickBillOpen(true)} style={styles.primaryBtn}>
            <Text style={styles.primaryText}>+ QUICK BILL</Text>
          </Pressable>
          <Pressable onPress={() => void seedSampleKiranaStore()} style={styles.secondaryBtn}>
            <Text style={styles.secondaryText}>LOAD SAMPLE KIRANA STORE</Text>
          </Pressable>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            LOW STOCK ALERTS ({stats.lowStockProducts.length})
          </Text>
          {stats.lowStockProducts.length === 0 ? (
            <Text style={styles.emptyText}>All products are above threshold.</Text>
          ) : (
            stats.lowStockProducts.map((p) => (
              <View key={p.id} style={styles.alertRow}>
                <View style={styles.alertInfo}>
                  <Text style={styles.itemName}>{p.name}</Text>
                  <Text style={styles.itemMeta}>
                    {p.stockQty} {p.unit} left (min {p.lowStockThreshold})
                  </Text>
                </View>
                <Pressable
                  onPress={() => void adjustStock(p.id, 10, 'Quick restock')}
                  style={styles.restockBtn}
                >
                  <Text style={styles.restockText}>+10 RESTOCK</Text>
                </Pressable>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      <QuickBillModal visible={quickBillOpen} onClose={() => setQuickBillOpen(false)} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  body: { padding: 16, gap: 14 },
  heroCard: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    gap: 8,
  },
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#6B675E', letterSpacing: 1 },
  heroAmount: { fontSize: 30, fontWeight: '700', color: '#141413', fontVariant: ['tabular-nums'] },
  rowSplit: { flexDirection: 'row', gap: 10, marginTop: 6 },
  statBox: {
    flex: 1,
    padding: 10,
    backgroundColor: '#F7F6F2',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    gap: 4,
  },
  statLabel: { fontSize: 10, fontWeight: '700', color: '#6B675E' },
  statValue: { fontSize: 15, fontWeight: '700', color: '#141413', fontVariant: ['tabular-nums'] },
  actionRow: { gap: 10 },
  primaryBtn: {
    minHeight: 48,
    backgroundColor: '#D9480F',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.6 },
  secondaryBtn: {
    minHeight: 44,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryText: { fontSize: 12, fontWeight: '700', color: '#141413' },
  card: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    gap: 10,
  },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: '#6B675E', letterSpacing: 1 },
  emptyText: { fontSize: 13, color: '#6B675E' },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderColor: '#E5E2DA',
  },
  alertInfo: { flex: 1, paddingRight: 8 },
  itemName: { fontSize: 14, fontWeight: '600', color: '#141413' },
  itemMeta: { fontSize: 12, color: '#D9480F', fontVariant: ['tabular-nums'] },
  restockBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    backgroundColor: '#141413',
    borderRadius: 6,
    justifyContent: 'center',
  },
  restockText: { fontSize: 11, fontWeight: '700', color: '#F7F6F2' },
})
