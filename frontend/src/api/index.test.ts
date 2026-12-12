import axios from 'axios'
import { beforeEach, expect, it, vi } from 'vitest'

const transport = vi.hoisted(() => ({
  get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn(),
  request: undefined as undefined | ((config: { headers: Record<string, string> }) => unknown),
  responseError: undefined as undefined | ((error: unknown) => unknown),
}))

vi.mock('axios', () => ({
  default: {
    create: () => ({
      get: transport.get, post: transport.post, put: transport.put, delete: transport.delete,
      interceptors: {
        request: { use: (handler: typeof transport.request) => { transport.request = handler } },
        response: { use: (_success: unknown, handler: typeof transport.responseError) => { transport.responseError = handler } },
      },
    }),
    isAxiosError: (error: unknown) => Boolean(error && typeof error === 'object' && 'isAxiosError' in error),
  },
}))

import { apiError, authApi, bookingApi, eventApi, setAuthHandlers } from './index'

beforeEach(() => {
  vi.clearAllMocks()
  transport.get.mockResolvedValue({ data: [{ id: 'event-1' }] })
  transport.post.mockResolvedValue({ data: { id: 'created-1' } })
  transport.put.mockResolvedValue({ data: { id: 'updated-1' } })
})

it('sends each endpoint request with its expected method, path, and payload', async () => {
  const credentials = { email: 'test@example.com', password: 'password-1234' }
  expect(await authApi.register(credentials)).toEqual({ id: 'created-1' })
  expect(await authApi.login(credentials)).toEqual({ id: 'created-1' })
  expect(transport.post).toHaveBeenCalledWith('/auth/register', credentials)
  expect(transport.post).toHaveBeenCalledWith('/auth/login', credentials)

  expect(await eventApi.list()).toEqual([{ id: 'event-1' }])
  const filters = { name: 'Jazz', venue: 'Hall', category: 'Music', price_min: '10' }
  await eventApi.search(filters)
  expect(transport.get).toHaveBeenCalledWith('/events')
  expect(transport.get).toHaveBeenCalledWith('/events/search', { params: filters })

  const input = { code: 'JAZZ', name: 'Jazz', venue: 'Hall', category: 'Music', starts_at: '2030-01-01T12:00:00Z', ticket_price: '20.00', available_seats: 10 }
  await eventApi.create(input)
  await eventApi.update('event-1', { name: 'New Jazz' })
  await eventApi.addSeats('event-1', 3)
  await eventApi.book('event-1', 2)
  await eventApi.remove('event-1')
  expect(transport.post).toHaveBeenCalledWith('/events', input)
  expect(transport.put).toHaveBeenCalledWith('/events/event-1', { name: 'New Jazz' })
  expect(transport.post).toHaveBeenCalledWith('/events/event-1/add-seats', { quantity: 3 })
  expect(transport.post).toHaveBeenCalledWith('/events/event-1/book', { quantity: 2 })
  expect(transport.delete).toHaveBeenCalledWith('/events/event-1')

  expect(await bookingApi.mine()).toEqual([{ id: 'event-1' }])
  await bookingApi.cancel('booking-1')
  expect(transport.get).toHaveBeenCalledWith('/bookings/me')
  expect(transport.post).toHaveBeenCalledWith('/bookings/booking-1/cancel')
})

it('attaches a token and expires the session only for protected 401 responses', async () => {
  const expired = vi.fn()
  setAuthHandlers(() => 'signed-token', expired)
  expect(transport.request?.({ headers: {} })).toEqual({ headers: { Authorization: 'Bearer signed-token' } })
  setAuthHandlers(() => null, expired)
  expect(transport.request?.({ headers: {} })).toEqual({ headers: {} })
  const protectedError = { isAxiosError: true, response: { status: 401 }, config: { url: '/events' } }
  await expect(transport.responseError?.(protectedError)).rejects.toBe(protectedError)
  expect(expired).toHaveBeenCalledTimes(1)
  await expect(transport.responseError?.({ ...protectedError, config: { url: '/auth/login' } })).rejects.toBeDefined()
  expect(expired).toHaveBeenCalledTimes(1)
})

it('turns API validation, conflict, network, and unknown failures into usable messages', () => {
  expect(apiError({ isAxiosError: true, response: { data: { detail: 'Email already registered' } } })).toBe('Email already registered')
  expect(apiError({ isAxiosError: true, response: { data: { detail: [{ msg: 'Invalid price' }] } } })).toBe('Invalid price')
  expect(apiError({ isAxiosError: true })).toMatch(/Unable to reach/)
  expect(apiError(new Error('secret transport detail'))).toMatch(/Something went wrong/)
  expect(axios.isAxiosError({ isAxiosError: true })).toBe(true)
})
