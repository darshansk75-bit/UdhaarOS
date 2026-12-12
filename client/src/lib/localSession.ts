export interface LocalMerchantSession {
  id?: string
  token?: string
  shopName: string
  email: string
  upiId: string
  signedInAt: string
}

const SESSION_KEY = 'udhaar_os_session'

export function getLocalSession(): LocalMerchantSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'shopName' in parsed &&
      'email' in parsed &&
      'upiId' in parsed &&
      'signedInAt' in parsed &&
      typeof parsed.shopName === 'string' &&
      typeof parsed.email === 'string' &&
      typeof parsed.upiId === 'string' &&
      typeof parsed.signedInAt === 'string'
    ) {
      return {
        id: 'id' in parsed && typeof parsed.id === 'string' ? parsed.id : undefined,
        token: 'token' in parsed && typeof parsed.token === 'string' ? parsed.token : undefined,
        shopName: parsed.shopName,
        email: parsed.email,
        upiId: parsed.upiId,
        signedInAt: parsed.signedInAt,
      }
    }
    return null
  } catch {
    return null
  }
}

export function saveLocalSession(session: LocalMerchantSession): void {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
}

export function clearLocalSession(): void {
  localStorage.removeItem(SESSION_KEY)
}
