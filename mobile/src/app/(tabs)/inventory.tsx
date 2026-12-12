import { useEffect, useState } from 'react'
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { adjustStock, upsertProduct } from '@/db/mutations'
import { getProducts, useDbTick } from '@/db/queries'
import { formatINR } from '@/lib/format'
import type { Product } from '@/types/contract'

export default function InventoryScreen() {
  const tick = useDbTick()
  const [search, setSearch] = useState('')
  const [lowStockOnly, setLowStockOnly] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [addOpen, setAddOpen] = useState(false)
  const [name, setName] = useState('')
  const [sku, setSku] = useState('')
  const [unit, setUnit] = useState('kg')
  const [price, setPrice] = useState('')
  const [stockQty, setStockQty] = useState('')
  const [threshold, setThreshold] = useState('5')

  useEffect(() => {
    void getProducts(search, lowStockOnly).then(setProducts)
  }, [search, lowStockOnly, tick])

  const handleAddProduct = async () => {
    if (!name.trim() || !sku.trim()) return
    await upsertProduct({
      name,
      sku,
      unit,
      price: Number(price) || 0,
      stockQty: Number(stockQty) || 0,
      lowStockThreshold: Number(threshold) || 5,
    })
    setName('')
    setSku('')
    setPrice('')
    setStockQty('')
    setAddOpen(false)
  }

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <TextInput
          placeholder="Search product or SKU..."
          value={search}
          onChangeText={setSearch}
          style={styles.searchInput}
        />
        <Pressable
          onPress={() => setLowStockOnly((prev) => !prev)}
          style={[styles.filterBtn, lowStockOnly && styles.filterActive]}
        >
          <Text style={[styles.filterText, lowStockOnly && styles.filterTextActive]}>
            LOW STOCK
          </Text>
        </Pressable>
        <Pressable onPress={() => setAddOpen(true)} style={styles.addBtn}>
          <Text style={styles.addText}>+ ADD</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.list}>
        {products.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No products match.</Text>
          </View>
        ) : (
          products.map((p) => {
            const isLow = p.stockQty <= p.lowStockThreshold
            return (
              <View key={p.id} style={styles.card}>
                <View style={styles.info}>
                  <Text style={styles.name}>{p.name}</Text>
                  <Text style={styles.meta}>
                    {p.sku} • {formatINR(p.price)}/{p.unit}
                  </Text>
                  <Text style={[styles.qty, isLow && styles.qtyLow]}>
                    {p.stockQty} {p.unit} {isLow ? '(LOW)' : ''}
                  </Text>
                </View>

                <View style={styles.steppers}>
                  <Pressable
                    onPress={() => void adjustStock(p.id, -1, 'Counter adjust')}
                    style={styles.stepBtn}
                  >
                    <Text style={styles.stepText}>-1</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void adjustStock(p.id, 5, 'Restock')}
                    style={styles.stepBtn}
                  >
                    <Text style={styles.stepText}>+5</Text>
                  </Pressable>
                </View>
              </View>
            )
          })
        )}
      </ScrollView>

      <Modal visible={addOpen} animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <View style={styles.modalWrap}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Add Product</Text>
            <Pressable onPress={() => setAddOpen(false)} style={styles.filterBtn}>
              <Text style={styles.filterText}>CLOSE</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.modalBody}>
            <TextInput
              placeholder="Product Name"
              value={name}
              onChangeText={setName}
              style={styles.input}
            />
            <TextInput
              placeholder="SKU (e.g. HBL-RICE-01)"
              value={sku}
              onChangeText={setSku}
              style={styles.input}
            />
            <TextInput
              placeholder="Unit (kg, L, pkt)"
              value={unit}
              onChangeText={setUnit}
              style={styles.input}
            />
            <TextInput
              placeholder="Price (₹)"
              keyboardType="decimal-pad"
              value={price}
              onChangeText={setPrice}
              style={styles.input}
            />
            <TextInput
              placeholder="Initial Stock Qty"
              keyboardType="numeric"
              value={stockQty}
              onChangeText={setStockQty}
              style={styles.input}
            />
            <TextInput
              placeholder="Low Stock Threshold"
              keyboardType="numeric"
              value={threshold}
              onChangeText={setThreshold}
              style={styles.input}
            />
            <Pressable onPress={() => void handleAddProduct()} style={styles.saveBtn}>
              <Text style={styles.saveText}>SAVE PRODUCT</Text>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F6F2' },
  toolbar: {
    flexDirection: 'row',
    gap: 6,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E5E2DA',
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 10,
    backgroundColor: '#F7F6F2',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    fontSize: 14,
  },
  filterBtn: {
    minHeight: 44,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  filterActive: { backgroundColor: '#141413', borderColor: '#141413' },
  filterText: { fontSize: 11, fontWeight: '700', color: '#141413' },
  filterTextActive: { color: '#F7F6F2' },
  addBtn: {
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: 'center',
    backgroundColor: '#D9480F',
    borderRadius: 6,
  },
  addText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
  },
  info: { flex: 1, paddingRight: 8, gap: 2 },
  name: { fontSize: 15, fontWeight: '600', color: '#141413' },
  meta: { fontSize: 12, color: '#6B675E', fontVariant: ['tabular-nums'] },
  qty: { fontSize: 13, fontWeight: '700', color: '#141413', fontVariant: ['tabular-nums'] },
  qtyLow: { color: '#D9480F' },
  steppers: { flexDirection: 'row', gap: 6 },
  stepBtn: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    backgroundColor: '#F7F6F2',
  },
  stepText: { fontSize: 13, fontWeight: '700', color: '#141413', fontVariant: ['tabular-nums'] },
  modalWrap: { flex: 1, backgroundColor: '#F7F6F2', paddingTop: 44 },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderColor: '#E5E2DA',
  },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#141413' },
  modalBody: { padding: 16, gap: 12 },
  input: {
    minHeight: 48,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E2DA',
    borderRadius: 6,
    fontSize: 15,
  },
  saveBtn: {
    minHeight: 48,
    backgroundColor: '#D9480F',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
})
