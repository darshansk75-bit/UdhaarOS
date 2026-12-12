import type {
  ResolveConflictRequest,
  ResolveConflictResponse,
  SimulateConflictRequest,
  SimulateConflictResponse,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse,
} from '../types/contract'
import { getLocalSession } from './localSession'

export const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

export interface AuthResponse {
  token: string
  merchant: {
    id: string
    shopName: string
    email: string
    upiId: string
  }
}

interface ApiErrorBody {
  error?: string
}

async function requestJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getLocalSession()?.token
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  })

  const data = (await response.json().catch(() => ({}))) as T & ApiErrorBody
  if (!response.ok) {
    throw new Error(data.error || 'Request failed.')
  }
  return data
}

export function getHealth(): Promise<{ ok: boolean; timestamp: string }> {
  return requestJson('/health')
}

export function loginMerchant(payload: { email: string; password: string }): Promise<AuthResponse> {
  return requestJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function registerMerchant(payload: {
  shopName: string
  email: string
  upiId: string
  password: string
}): Promise<AuthResponse> {
  return requestJson('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function getGoogleAuthStatus(): Promise<{ configured: boolean }> {
  try {
    return await requestJson('/auth/google/status')
  } catch {
    return { configured: false }
  }
}

export function syncPush(payload: SyncPushRequest): Promise<SyncPushResponse> {
  return requestJson('/sync/push', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function syncPull(since?: string): Promise<SyncPullResponse> {
  const query = since ? `?since=${encodeURIComponent(since)}` : ''
  return requestJson(`/sync/pull${query}`)
}

export function resolveConflict(payload: ResolveConflictRequest): Promise<ResolveConflictResponse> {
  return requestJson('/sync/resolve', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function simulateConflict(
  payload: SimulateConflictRequest,
): Promise<SimulateConflictResponse> {
  return requestJson('/sync/simulate-conflict', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}
