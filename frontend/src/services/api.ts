import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { ApiEnvelope, AuthPayload } from '@/types'

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000/api/v1'

let accessToken: string | null = null
let onSessionExpired: (() => void) | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}
export function setSessionExpiredHandler(fn: () => void) {
  onSessionExpired = fn
}

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
  timeout: 60000, // Render free tier can cold-start slowly
})

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

let refreshing: Promise<AuthPayload | null> | null = null

export function refreshSession(): Promise<AuthPayload | null> {
  if (!refreshing) {
    refreshing = axios
      .post<ApiEnvelope<AuthPayload>>(`${API_BASE}/auth/refresh/`, null, {
        withCredentials: true,
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      })
      .then((r) => {
        setAccessToken(r.data.data.access_token)
        return r.data.data
      })
      .catch(() => {
        setAccessToken(null)
        return null
      })
      .finally(() => {
        refreshing = null
      })
  }
  return refreshing
}

api.interceptors.response.use(
  (r) => r,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined
    if (error.response?.status === 401 && original && !original._retry && !original.url?.includes('/auth/')) {
      original._retry = true
      const session = await refreshSession()
      if (session) return api(original)
      onSessionExpired?.()
    }
    return Promise.reject(error)
  },
)

export function errorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const body = err.response?.data as ApiEnvelope<unknown> | undefined
    if (body?.error?.message) return body.error.message
    if (!err.response) return 'Cannot reach the server. It may be waking up — try again in a moment.'
  }
  return fallback
}

/** Field errors from a DRF validation response, flattened to { field: message }. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!axios.isAxiosError(err)) return {}
  const details = (err.response?.data as ApiEnvelope<unknown> | undefined)?.error?.details
  if (!details || typeof details !== 'object') return {}
  return Object.fromEntries(
    Object.entries(details as Record<string, unknown>).map(([k, v]) => [k, Array.isArray(v) ? String(v[0]) : String(v)]),
  )
}

export async function unwrap<T>(p: Promise<{ data: ApiEnvelope<T> }>): Promise<T> {
  return (await p).data.data
}

export function newIdempotencyKey(): string {
  return crypto.randomUUID()
}
