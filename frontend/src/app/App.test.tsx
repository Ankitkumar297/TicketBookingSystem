import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Link, MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { AppRoutes } from './App'
import { AuthProvider } from '../auth/AuthContext'
import { authApi } from '../api'

vi.mock('../api', () => ({
  authApi: { login: vi.fn(), register: vi.fn() },
  eventApi: { list: vi.fn().mockResolvedValue([]), search: vi.fn().mockResolvedValue([]) },
  bookingApi: { mine: vi.fn().mockResolvedValue([]) },
  setAuthHandlers: vi.fn(),
  apiError: (error: Error) => error.message,
}))

function mount(path: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}><AuthProvider><Link to="/admin">Try admin</Link><AppRoutes /></AuthProvider></MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

it('redirects guests from protected pages to login', () => {
  mount('/events')
  expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument()
})

it('validates registration and shows confirmation', async () => {
  vi.mocked(authApi.register).mockResolvedValue({ id: 'u1', email: 'person@example.com', role: 'user' })
  mount('/register')
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'person@example.com' } })
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'long-secret-123' } })
  fireEvent.click(screen.getByRole('button', { name: /create account/i }))
  await waitFor(() => expect(authApi.register).toHaveBeenCalled())
  expect(await screen.findByRole('heading', { name: /you’re in/i })).toBeInTheDocument()
})

it('logs in a user and rejects the admin route', async () => {
  vi.mocked(authApi.login).mockResolvedValue({ access_token: 'token', token_type: 'bearer', user: { id: 'u1', email: 'person@example.com', role: 'user' } })
  mount('/login')
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'person@example.com' } })
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'long-secret-123' } })
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }))
  expect(await screen.findByRole('heading', { name: /find your next moment/i })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /^admin$/i })).not.toBeInTheDocument()
  fireEvent.click(screen.getByRole('link', { name: /try admin/i }))
  expect(screen.getByText(/access denied/i)).toBeInTheDocument()
})

it('shows login errors without creating a session', async () => {
  vi.mocked(authApi.login).mockRejectedValue(new Error('Invalid credentials'))
  mount('/login')
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'person@example.com' } })
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'wrong-password' } })
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid credentials')
  expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument()
})

it('logs out and removes protected navigation', async () => {
  vi.mocked(authApi.login).mockResolvedValue({ access_token: 'token', token_type: 'bearer', user: { id: 'u1', email: 'person@example.com', role: 'user' } })
  mount('/login')
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'person@example.com' } })
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'long-secret-123' } })
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }))
  expect(await screen.findByRole('heading', { name: /find your next moment/i })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /log out/i }))
  expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument()
})

it('shows registration errors without accepting an account', async () => {
  vi.mocked(authApi.register).mockRejectedValue(new Error('Email already registered'))
  mount('/register')
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'person@example.com' } })
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'long-secret-123' } })
  fireEvent.click(screen.getByRole('button', { name: /create account/i }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Email already registered')
  expect(screen.getByRole('heading', { name: /create your account/i })).toBeInTheDocument()
})

it('clears an expired token and asks for sign-in again', async () => {
  const expiredToken = `header.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) - 1 }))}.signature`
  vi.mocked(authApi.login).mockResolvedValue({ access_token: expiredToken, token_type: 'bearer', user: { id: 'u1', email: 'person@example.com', role: 'user' } })
  mount('/login')
  fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'person@example.com' } })
  fireEvent.change(screen.getByLabelText(/^password$/i), { target: { value: 'long-secret-123' } })
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }))
  expect(await screen.findByRole('alert')).toHaveTextContent(/session expired/i)
})
