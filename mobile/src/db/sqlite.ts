import * as SQLite from 'expo-sqlite'

let dbInstance: SQLite.SQLiteDatabase | null = null
const listeners = new Set<() => void>()

export function subscribeDbChanges(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function notifyDbChange(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100
}

export function newId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = Math.floor(Math.random() * 16)
    const v = ch === 'x' ? r : (r & 0x3) | 0x8
    return v.toString(16)
  })
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbInstance) {
    dbInstance = await SQLite.openDatabaseAsync('udhaar_os.db')
  }
  return dbInstance
}

export async function initDb(): Promise<void> {
  const db = await getDb()
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      balance REAL NOT NULL DEFAULT 0,
      creditLimit REAL NOT NULL DEFAULT 5000,
      version INTEGER NOT NULL DEFAULT 0,
      updatedAt TEXT NOT NULL,
      syncStatus TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      sku TEXT NOT NULL,
      unit TEXT NOT NULL,
      price REAL NOT NULL,
      stockQty REAL NOT NULL,
      lowStockThreshold REAL NOT NULL DEFAULT 5,
      version INTEGER NOT NULL DEFAULT 0,
      updatedAt TEXT NOT NULL,
      syncStatus TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ledger_entries (
      id TEXT PRIMARY KEY NOT NULL,
      idempotencyKey TEXT NOT NULL,
      customerId TEXT NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      items TEXT NOT NULL,
      note TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      syncStatus TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sync_queue (
      idempotencyKey TEXT PRIMARY KEY NOT NULL,
      entityType TEXT NOT NULL,
      entityId TEXT NOT NULL,
      mutationType TEXT NOT NULL,
      baseVersion INTEGER NOT NULL,
      payload TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      status TEXT NOT NULL,
      conflictData TEXT
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY NOT NULL,
      action TEXT NOT NULL,
      entityType TEXT NOT NULL,
      entityId TEXT NOT NULL,
      summary TEXT NOT NULL,
      before TEXT,
      after TEXT,
      timestamp TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `)
}

export async function getAppMeta<T = unknown>(key: string): Promise<T | null> {
  const db = await getDb()
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM app_meta WHERE key = ?', key)
  if (!row) return null
  try {
    return JSON.parse(row.value) as T
  } catch {
    return null
  }
}

export async function setAppMeta(key: string, value: unknown): Promise<void> {
  const db = await getDb()
  await db.runAsync(
    'INSERT OR REPLACE INTO app_meta (key, value) VALUES (?, ?)',
    key,
    JSON.stringify(value),
  )
  notifyDbChange()
}

export async function deleteAppMeta(key: string): Promise<void> {
  const db = await getDb()
  await db.runAsync('DELETE FROM app_meta WHERE key = ?', key)
  notifyDbChange()
}
