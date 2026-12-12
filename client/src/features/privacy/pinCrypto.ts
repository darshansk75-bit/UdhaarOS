import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../../db/dexie'

export async function hashPin(pin: string): Promise<string> {
  const encoded = new TextEncoder().encode(pin)
  const buffer = await crypto.subtle.digest('SHA-256', encoded)
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

export async function setAppPin(pin: string): Promise<void> {
  if (!/^\d{4}$/.test(pin)) {
    throw new Error('PIN must be exactly 4 digits.')
  }
  const hashed = await hashPin(pin)
  await db.appMeta.put({ key: 'pinHash', value: hashed })
}

export async function verifyAppPin(pin: string): Promise<boolean> {
  const stored = await db.appMeta.get('pinHash')
  if (!stored || typeof stored.value !== 'string') {
    return false
  }
  const hashed = await hashPin(pin)
  return hashed === stored.value
}

export async function clearAppPin(): Promise<void> {
  await db.appMeta.delete('pinHash')
}

export function usePrivacySettings() {
  const maskPiiMeta = useLiveQuery(() => db.appMeta.get('maskPii'), [], undefined)
  const pinHashMeta = useLiveQuery(() => db.appMeta.get('pinHash'), [], undefined)

  const maskPii = maskPiiMeta?.value === true
  const hasPin = typeof pinHashMeta?.value === 'string' && pinHashMeta.value.length > 0

  const toggleMaskPii = async (): Promise<void> => {
    await db.appMeta.put({ key: 'maskPii', value: !maskPii })
  }

  return {
    maskPii,
    hasPin,
    toggleMaskPii,
  }
}
