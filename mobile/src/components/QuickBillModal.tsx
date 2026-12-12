import { useEffect, useState } from 'react'
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { recordCashPayment, recordCreditSale } from '../db/mutations'
import { getCustomers, getProducts, useDbTick } from '../db/queries'
import { roundMoney } from '../db/sqlite'
import { formatINR } from '../lib/format'
import type { Customer, Product } from '../types/contract'

interface QuickBillModalProps {
  visible: boolean
  onClose: () => void
  defaultCustomerId?: string
  defaultMode?: 'CREDIT_SALE' | 'CASH_PAYMENT'
}

export default function QuickBillModal({
  visible,
  onClose,
  defaultCustomerId = '',
  defaultMode = 'CREDIT_SALE',
}: QuickBillModalProps) {
  const tick = useDbTick()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [mode, setMode] = useState<'CREDIT_SALE' | 'CASH_PAYMENT'>(defaultMode)
  const [customerId, setCustomerId] = useState(defaultCustomerId)
  const [selectedItems, setSelectedItems] = useState<Array<{ productId: string; qty: number }>>([])
  const [cashAmount, setCashAmount] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!visible) return
    void Promise.all([getCustomers(''), getProducts('', false)]).then(([c, p]) => {
      setCustomers(c)
      setProducts(p)
    })
  }, [visible, tick])

  useEffect(() => {
    if (visible) {
      setMode(defaultMode)
      setCustomerId(defaultCustomerId)
      setSelectedItems([])
      setCashAmount('')
      setNote('')
      setError(null)
    }
  }, [visible, defaultCustomerId, defaultMode])

  const productMap = new Map(products.map((p) => [p.id, p]))
  const selectedCustomer = customers.find((c) => c.id === customerId)
  const grandTotal = roundMoney(
    selectedItems.reduce((sum, item) => {
      const p = productMap.get(item.productId)
      return sum + (p ? p.price * item.qty : 0)
    }, 0),
  )

  const toggleProduct = (product: Product) => {
    if (product.stockQty <= 0) return
    setSelectedItems((prev) => {
      const exists = prev.find((item) => item.productId === product.id)
      if (exists) return prev.filter((item) => item.productId !== product.id)
      return [...prev, { productId: product.id, qty: 1 }]
    })
  }

  const updateQty = (productId: string, delta: number, maxQty: number) => {
    setSelectedItems((prev) =>
      prev.map((item) =>
        item.productId === productId
          ? { ...item, qty: Math.max(1, Math.min(maxQty, item.qty + delta)) }
          : item,
      ),
    )
  }

  const handleSubmit = async () => {
    setError(null)
    if (!customerId) {
      setError('Select a customer first.')
      return
    }
    setSaving(true)
    try {
      if (mode === 'CREDIT_SALE') {
        await recordCreditSale({ customerId, items: selectedItems, note })
      } else {
        await recordCashPayment({ customerId, amount: Number(cashAmount) || 0, note })
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save entry.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Quick Bill</Text>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Text style={styles.closeText}>CLOSE</Text>
          </Pressable>
        </View>

        <View style={styles.segment}>
          <Pressable
            onPress={() => setMode('CREDIT_SALE')}
            style={[styles.segmentBtn, mode === 'CREDIT_SALE' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, mode === 'CREDIT_SALE' && styles.segmentTextActive]}>
              CREDIT SALE
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setMode('CASH_PAYMENT')}
            style={[styles.segmentBtn, mode === 'CASH_PAYMENT' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, mode === 'CASH_PAYMENT' && styles.segmentTextActive]}>
              CASH PAYMENT
            </Text>
          </Pressable>
        </View>

        <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
          <Text style={styles.label}>CUSTOMER</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {customers.map((c) => {
              const active = c.id === customerId
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCustomerId(c.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {c.name} ({formatINR(c.balance)})
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>

          {mode === 'CREDIT_SALE' ? (
            <View style={styles.section}>
              <Text style={styles.label}>SELECT ITEMS</Text>
              {products.map((p) => {
                const chosen = selectedItems.find((item) => item.productId === p.id)
                return (
                  <View key={p.id} style={styles.itemCard}>
                    <Pressable onPress={() => toggleProduct(p)} style={styles.itemInfo}>
                      <Text style={styles.itemName}>{p.name}</Text>
                      <Text style={styles.itemMeta}>
                        {formatINR(p.price)}/{p.unit} • {p.stockQty} left
                      </Text>
                    </Pressable>
                    {chosen ? (
                      <View style={styles.stepper}>
                        <Pressable
                          onPress={() => updateQty(p.id, -1, p.stockQty)}
                          style={styles.stepBtn}
                        >
                          <Text style={styles.stepText}>-</Text>
                        </Pressable>
                        <Text style={styles.qtyText}>{chosen.qty}</Text>
                        <Pressable
                          onPress={() => updateQty(p.id, 1, p.stockQty)}
                          style={styles.stepBtn}
                        >
                          <Text style={styles.stepText}>+</Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => toggleProduct(p)}
                        disabled={p.stockQty <= 0}
                        style={styles.addBtn}
                      >
                        <Text style={styles.addBtnText}>
                          {p.stockQty <= 0 ? 'OUT' : '+ ADD'}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )
              })}
            </View>
          ) : (
            <View style={styles.section}>
              <View style={styles.rowBetween}>
                <Text style={styles.label}>AMOUNT RECEIVED (₹)</Text>
                {selectedCustomer && selectedCustomer.balance > 0 && (
                  <Pressable onPress={() => setCashAmount(selectedCustomer.balance.toFixed(2))}>
                    <Text style={styles.fillLink}>
                      FULL ({formatINR(selectedCustomer.balance)})
                    </Text>
                  </Pressable>
                )}
              </View>
              <TextInput
                keyboardType="decimal-pad"
                placeholder="0.00"
                value={cashAmount}
                onChangeText={setCashAmount}
                style={styles.input}
              />
            </View>
          )}

          <Text style={styles.label}>NOTE</Text>
          <TextInput
            placeholder="Optional note"
            value={note}
            onChangeText={setNote}
            style={styles.input}
          />

          {error && <Text style={styles.errorText}>{error}</Text>}
        </ScrollView>

        <View style={styles.footer}>
          {mode === 'CREDIT_SALE' && (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>GRAND TOTAL</Text>
              <Text style={styles.totalValue}>{formatINR(grandTotal)}</Text>
            </View>
          )}
          <Pressable
            onPress={() => void handleSubmit()}
            disabled={saving}
            style={styles.submitBtn}
          >
            <Text style={styles.submitText}>
              {saving
                ? 'SAVING...'
                : mode === 'CREDIT_SALE'
                  ? 'RECORD CREDIT SALE'
                  : 'RECORD CASH PAYMENT'}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2', paddingTop: 44 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E5E2DA',
  },
  title: { fontSize: 18, fontWeight: '700', color: '#141413' },
  closeBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  closeText: { fontSize: 12, fontWeight: '600', color: '#141413' },
  segment: {
    flexDirection: 'row',
    margin: 16,
    padding: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  segmentBtn: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: 4 },
  segmentActive: { backgroundColor: '#141413' },
  segmentText: { fontSize: 12, fontWeight: '600', color: '#6B675E' },
  segmentTextActive: { color: '#F7F6F2' },
  body: { flex: 1 },
  bodyContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
  label: { fontSize: 11, fontWeight: '700', color: '#6B675E', letterSpacing: 1 },
  chipRow: { flexGrow: 0 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    marginRight: 8,
  },
  chipActive: { backgroundColor: '#141413', borderColor: '#141413' },
  chipText: { fontSize: 13, color: '#141413' },
  chipTextActive: { color: '#F7F6F2' },
  section: { gap: 8 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  itemInfo: { flex: 1, paddingRight: 8 },
  itemName: { fontSize: 14, fontWeight: '600', color: '#141413' },
  itemMeta: { fontSize: 12, color: '#6B675E', fontVariant: ['tabular-nums'] },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    minWidth: 40,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    backgroundColor: '#F7F6F2',
  },
  stepText: { fontSize: 16, fontWeight: '700', color: '#141413' },
  qtyText: { fontSize: 14, fontWeight: '700', color: '#141413', fontVariant: ['tabular-nums'] },
  addBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  addBtnText: { fontSize: 12, fontWeight: '700', color: '#141413' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  fillLink: { fontSize: 12, fontWeight: '700', color: '#D9480F' },
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    fontSize: 15,
    color: '#141413',
  },
  errorText: { fontSize: 13, color: '#D9480F', fontWeight: '600' },
  footer: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#E5E2DA',
    gap: 10,
  },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 12, fontWeight: '700', color: '#6B675E' },
  totalValue: { fontSize: 18, fontWeight: '700', color: '#141413', fontVariant: ['tabular-nums'] },
  submitBtn: {
    minHeight: 48,
    backgroundColor: '#D9480F',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', letterSpacing: 0.6 },
})
