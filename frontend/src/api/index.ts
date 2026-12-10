import axios from 'axios'
import type { Booking, BookingHistory, Event, EventFilters, EventInput, LoginResult, User } from './types'

const client = axios.create({ baseURL: '/api', timeout: 15000 })
let tokenGetter: () => string | null = () => null
let unauthorizedHandler: () => void = () => undefined

export function setAuthHandlers(getToken: () => string | null, onUnauthorized: () => void) {
  tokenGetter = getToken
  unauthorizedHandler = onUnauthorized
}

client.interceptors.request.use(config => {
  const token = tokenGetter()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

client.interceptors.response.use(response => response, error => {
  if (axios.isAxiosError(error) && error.response?.status === 401 && !String(error.config?.url).startsWith('/auth/')) unauthorizedHandler()
  return Promise.reject(error)
})

export function apiError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg)
    if (!error.response) return 'Unable to reach the server. Please try again.'
  }
  return 'Something went wrong. Please try again.'
}

export const authApi = {
  register: async (input: { email: string; password: string }): Promise<User> => (await client.post('/auth/register', input)).data,
  login: async (input: { email: string; password: string }): Promise<LoginResult> => (await client.post('/auth/login', input)).data,
}

export const eventApi = {
  list: async (): Promise<Event[]> => (await client.get('/events')).data,
  search: async (filters: EventFilters): Promise<Event[]> => (await client.get('/events/search', { params: filters })).data,
  create: async (input: EventInput): Promise<Event> => (await client.post('/events', input)).data,
  update: async (id: string, input: Partial<EventInput>): Promise<Event> => (await client.put(`/events/${id}`, input)).data,
  remove: async (id: string): Promise<void> => { await client.delete(`/events/${id}`) },
  addSeats: async (id: string, quantity: number): Promise<Event> => (await client.post(`/events/${id}/add-seats`, { quantity })).data,
  book: async (id: string, quantity: number): Promise<Booking> => (await client.post(`/events/${id}/book`, { quantity })).data,
}

export const bookingApi = {
  mine: async (): Promise<BookingHistory[]> => (await client.get('/bookings/me')).data,
  cancel: async (id: string): Promise<Booking> => (await client.post(`/bookings/${id}/cancel`)).data,
}
