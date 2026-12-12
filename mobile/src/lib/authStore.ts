import * as SecureStore from 'expo-secure-store'

export interface MerchantProfile {
  id: string
  shopName: string
  email: string
  upiId: string
}

const TOKEN_KEY = 'udhaar_auth_token'
const PROFILE_KEY = 'udhaar_merchant_profile'

let cachedToken: string | null = null
let cachedProfile: MerchantProfile | null = null

export async function hydrateAuthSession(): Promise<void> {
  const [token, profileJson] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY),
    SecureStore.getItemAsync(PROFILE_KEY),
  ])
  cachedToken = token
  if (profileJson) {
    try {
      cachedProfile = JSON.parse(profileJson) as MerchantProfile
    } catch {
      cachedProfile = null
    }
  }
}

export function getAuthToken(): string | null {
  return cachedToken
}

export function getMerchantProfile(): MerchantProfile | null {
  return cachedProfile
}

export async function saveAuthSession(token: string, merchant: MerchantProfile): Promise<void> {
  cachedToken = token
  cachedProfile = merchant
  await Promise.all([
    SecureStore.setItemAsync(TOKEN_KEY, token),
    SecureStore.setItemAsync(PROFILE_KEY, JSON.stringify(merchant)),
  ])
}

export async function clearAuthSession(): Promise<void> {
  cachedToken = null
  cachedProfile = null
  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN_KEY),
    SecureStore.deleteItemAsync(PROFILE_KEY),
  ])
}
