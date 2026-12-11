import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { authApi, setAuthHandlers } from '../api'
import type { User } from '../api/types'

interface Session { token: string; user: User }
interface AuthState {
  session: Session | null
  login: (email: string, password: string) => Promise<User>
  logout: () => void
  expired: boolean
}
const Context = createContext<AuthState | null>(null)

function tokenExpiry(token: string): number | null {
  try {
    const encoded = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, '='))) as { exp?: number }
    return payload.exp ? payload.exp * 1000 : null
  } catch { return null }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [expired, setExpired] = useState(false)
  const queryClient = useQueryClient()
  const logout = () => { setSession(null); setExpired(false); queryClient.clear() }

  useEffect(() => {
    setAuthHandlers(() => session?.token ?? null, () => { setSession(null); setExpired(true); queryClient.clear() })
  }, [session, queryClient])

  useEffect(() => {
    if (!session) return
    const expiry = tokenExpiry(session.token)
    if (expiry === null) return
    const delay = expiry - Date.now()
    if (delay <= 0) { setSession(null); setExpired(true); queryClient.clear(); return }
    const timer = window.setTimeout(() => { setSession(null); setExpired(true); queryClient.clear() }, delay)
    return () => window.clearTimeout(timer)
  }, [session, queryClient])

  const value = useMemo<AuthState>(() => ({
    session, expired, logout,
    login: async (email, password) => {
      const result = await authApi.login({ email, password })
      setSession({ token: result.access_token, user: result.user })
      setExpired(false)
      return result.user
    },
  }), [session, expired, queryClient])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useAuth(): AuthState {
  const value = useContext(Context)
  if (!value) throw new Error('AuthProvider is required')
  return value
}
