import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, Sparkles } from 'lucide-react'
import { authApi, apiError } from '../api'
import { useAuth } from '../auth/AuthContext'

function AuthLayout({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return <div className="auth-layout"><div className="auth-story"><Link className="brand auth-brand" to="/login"><span className="brand-mark">G<span>.</span></span><span>gatherline</span></Link><div className="story-content"><span className="eyebrow light">THE BEST DAYS ARE THE ONES YOU SHOW UP FOR</span><h1>Make room for<br /><em>what moves you.</em></h1><p>Discover something worth leaving the house for. Find your people. Be there.</p><div className="story-line" /></div><span className="story-foot">A little more living, together. © 2026 Gatherline</span></div><main className="auth-main"><div className="auth-card"><span className="eyebrow">YOUR NEXT STORY STARTS HERE</span><h2>{title}</h2><p className="auth-subtitle">{subtitle}</p>{children}</div></main></div>
}

export function LoginPage() {
  const { login, session, expired } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (session) return <Navigate to={session.user.role === 'admin' ? '/admin' : '/events'} replace />
  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try { const user = await login(email.trim(), password); navigate(user.role === 'admin' ? '/admin' : '/events', { replace: true }) }
    catch (cause) { setError(apiError(cause)) }
    finally { setBusy(false) }
  }
  return <AuthLayout title="Welcome back." subtitle="Your seat at the good stuff is waiting.">
    {expired && <div className="form-alert" role="alert">Your session expired. Please sign in again.</div>}
    {error && <div className="form-alert" role="alert">{error}</div>}
    <form onSubmit={submit} className="auth-form">
      <label htmlFor="login-email">Email address</label><input id="login-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" />
      <label htmlFor="login-password">Password</label><div className="password-wrap"><input id="login-password" type={visible ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" /><button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}><Eye size={18} /></button></div>
      <button className="button button-primary full" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={18} /></button>
    </form><p className="auth-switch">New around here? <Link to="/register">Create an account</Link></p>
  </AuthLayout>
}

export function RegisterPage() {
  const { session } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState(false)
  if (session) return <Navigate to="/events" replace />
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (password.length < 12) { setError('Use at least 12 characters for your password.'); return }
    setBusy(true); setError('')
    try { await authApi.register({ email: email.trim(), password }); setCreated(true) }
    catch (cause) { setError(apiError(cause)) }
    finally { setBusy(false) }
  }
  return <AuthLayout title={created ? 'You’re in.' : 'Create your account.'} subtitle={created ? 'Account created. Your next great night awaits.' : 'One account. All the moments you don’t want to miss.'}>
    {created ? <div className="success-panel"><Sparkles size={28} /><p>Account created. Sign in to explore events and book your place.</p><Link className="button button-primary" to="/login">Go to sign in <ArrowRight size={18} /></Link></div> : <>
      {error && <div className="form-alert" role="alert">{error}</div>}
      <form onSubmit={submit} className="auth-form">
        <label htmlFor="register-email">Email address</label><input id="register-email" type="email" autoComplete="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" />
        <label htmlFor="register-password">Password</label><div className="password-wrap"><input id="register-password" type={visible ? 'text' : 'password'} autoComplete="new-password" required minLength={12} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 12 characters" /><button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}><EyeOff size={18} /></button></div>
        <p className="form-hint">Minimum 12 characters. Keep it unique to this account.</p>
        <button className="button button-primary full" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'} <ArrowRight size={18} /></button>
      </form><p className="auth-switch">Already a member? <Link to="/login">Sign in</Link></p>
    </>}
  </AuthLayout>
}
