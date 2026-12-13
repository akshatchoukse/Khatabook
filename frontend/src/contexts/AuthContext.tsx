import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { refreshSession, setAccessToken, setSessionExpiredHandler } from '@/services/api'
import { authService } from '@/services/auth'
import type { AuthPayload, Business, User } from '@/types'

interface AuthState {
  user: User | null
  business: Business | null
  status: 'loading' | 'authenticated' | 'anonymous'
  signIn: (payload: AuthPayload) => void
  signOut: () => Promise<void>
  setBusiness: (b: Business) => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [business, setBusiness] = useState<Business | null>(null)
  const [status, setStatus] = useState<AuthState['status']>('loading')

  const signIn = useCallback((p: AuthPayload) => {
    setAccessToken(p.access_token)
    setUser(p.user)
    setBusiness(p.business)
    setStatus('authenticated')
  }, [])

  const clear = useCallback(() => {
    setAccessToken(null)
    setUser(null)
    setBusiness(null)
    setStatus('anonymous')
    qc.clear()
  }, [qc])

  const signOut = useCallback(async () => {
    try {
      await authService.logout()
    } finally {
      clear()
    }
  }, [clear])

  useEffect(() => {
    setSessionExpiredHandler(clear)
    refreshSession().then((s) => (s ? signIn(s) : setStatus('anonymous')))
  }, [clear, signIn])

  // Keep the short-lived access token fresh while the tab is open.
  useEffect(() => {
    if (status !== 'authenticated') return
    const id = setInterval(() => refreshSession().then((s) => !s && clear()), 12 * 60 * 1000)
    return () => clearInterval(id)
  }, [status, clear])

  const value = useMemo(
    () => ({ user, business, status, signIn, signOut, setBusiness }),
    [user, business, status, signIn, signOut],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
