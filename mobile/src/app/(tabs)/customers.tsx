import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useRouter } from 'expo-router'
import { getCustomers, useDbTick } from '@/db/queries'
import { getAppMeta, setAppMeta } from '@/db/sqlite'
import { formatINR, maskPhone } from '@/lib/format'
import type { Customer } from '@/types/contract'

export default function CustomersScreen() {
  const router = useRouter()
  const tick = useDbTick()
  const [search, setSearch] = useState('')
  const [maskPii, setMaskPii] = useState(false)
  const [customers, setCustomers] = useState<Customer[]>([])

  useEffect(() => {
    void Promise.all([getCustomers(search), getAppMeta<boolean>('maskPii')]).then(
      ([list, mask]) => {
        setCustomers(list)
        setMaskPii(mask === true)
      },
    )
  }, [search, tick])

  const handleToggleMask = () => {
    void setAppMeta('maskPii', !maskPii)
  }

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <TextInput
          placeholder="Search customer or phone..."
          value={search}
          onChangeText={setSearch}
          style={styles.searchInput}
        />
        <Pressable onPress={handleToggleMask} style={styles.maskBtn}>
          <Text style={styles.maskText}>{maskPii ? 'UNMASK' : 'MASK PII'}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {customers.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No customers found.</Text>
          </View>
        ) : (
          customers.map((c) => {
            const ratio = c.creditLimit > 0 ? Math.min(1, Math.max(0, c.balance / c.creditLimit)) : 0
            return (
              <Pressable
                key={c.id}
                onPress={() => router.push({ pathname: '/customer/[id]', params: { id: c.id } })}
                style={styles.card}
              >
                <View style={styles.rowBetween}>
                  <View>
                    <Text style={styles.name}>{c.name}</Text>
                    <Text style={styles.phone}>{maskPhone(c.phone, maskPii)}</Text>
                  </View>
                  <View style={styles.rightCol}>
                    <Text style={styles.balance}>{formatINR(c.balance)}</Text>
                    <Text style={styles.limit}>Limit {formatINR(c.creditLimit)}</Text>
                  </View>
                </View>

                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${Math.round(ratio * 100)}%` }]} />
                </View>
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
  toolbar: {
    flexDirection: 'row',
    gap: 8,
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E5E2DA',
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    backgroundColor: '#F7F6F2',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    fontSize: 14,
  },
  maskBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  maskText: { fontSize: 11, fontWeight: '700', color: '#141413' },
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
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '600', color: '#141413' },
  phone: { fontSize: 12, color: '#6B675E', fontVariant: ['tabular-nums'] },
  rightCol: { alignItems: 'flex-end' },
  balance: { fontSize: 16, fontWeight: '700', color: '#141413', fontVariant: ['tabular-nums'] },
  limit: { fontSize: 11, color: '#6B675E', fontVariant: ['tabular-nums'] },
  barTrack: { height: 6, backgroundColor: '#F7F6F2', borderRadius: 3, overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#D9480F' },
})
