import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AdminPage } from './AdminPage'
import { eventApi } from '../api'
import type { Event } from '../api/types'

vi.mock('../api', () => ({ eventApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), addSeats: vi.fn() }, apiError: (error: Error) => error.message }))

const event: Event = { id: 'e1', code: 'JAZZ-1', name: 'Jazz Night', venue: 'City Hall', category: 'Music', starts_at: '2030-01-01T20:00:00Z', ticket_price: '25.50', available_seats: 10 }
function mount() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AdminPage /></QueryClientProvider>) }
beforeEach(() => { vi.clearAllMocks(); vi.mocked(eventApi.list).mockResolvedValue([event]); vi.mocked(eventApi.create).mockResolvedValue(event); vi.mocked(eventApi.update).mockResolvedValue(event); vi.mocked(eventApi.remove).mockResolvedValue(); vi.mocked(eventApi.addSeats).mockResolvedValue({ ...event, available_seats: 15 }) })
afterEach(cleanup)

it('creates an event with validated details', async () => {
  mount()
  await screen.findByText('Jazz Night')
  expect(screen.getByText('1 event')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /new event/i }))
  fireEvent.change(screen.getByLabelText('Event code'), { target: { value: 'ART-2' } })
  fireEvent.change(screen.getByLabelText('Event name'), { target: { value: 'Art Show' } })
  fireEvent.change(screen.getByLabelText('Venue'), { target: { value: 'Gallery' } })
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Art' } })
  fireEvent.change(screen.getByLabelText('Date and time'), { target: { value: '2030-02-01T20:00' } })
  fireEvent.change(screen.getByLabelText('Ticket price'), { target: { value: '10.00' } })
  fireEvent.change(screen.getByLabelText('Available seats'), { target: { value: '50' } })
  fireEvent.click(screen.getByRole('button', { name: /create event/i }))
  await waitFor(() => expect(eventApi.create).toHaveBeenCalledWith(expect.objectContaining({ code: 'ART-2', name: 'Art Show', available_seats: 50 })))
  expect(await screen.findByText(/event created/i)).toBeInTheDocument()
})

it('edits an event and adds seats', async () => {
  mount()
  await screen.findByText('Jazz Night')
  fireEvent.click(screen.getByRole('button', { name: /edit jazz night/i }))
  fireEvent.change(screen.getByLabelText('Event name'), { target: { value: 'Late Jazz' } })
  fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
  await waitFor(() => expect(eventApi.update).toHaveBeenCalledWith('e1', expect.objectContaining({ name: 'Late Jazz' })))
  fireEvent.click(screen.getByRole('button', { name: /add seats for jazz night/i }))
  fireEvent.change(screen.getByLabelText('Additional seats'), { target: { value: '5' } })
  fireEvent.click(screen.getByRole('button', { name: /confirm seats/i }))
  await waitFor(() => expect(eventApi.addSeats).toHaveBeenCalledWith('e1', 5))
})

it('requires confirmation before deletion', async () => {
  mount()
  await screen.findByText('Jazz Night')
  fireEvent.click(screen.getByRole('button', { name: /delete jazz night/i }))
  expect(screen.getByRole('dialog', { name: /delete this event/i })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /close dialog/i })).toHaveFocus()
  expect(eventApi.remove).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /delete event/i }))
  await waitFor(() => expect(eventApi.remove).toHaveBeenCalledWith('e1'))
})

it('shows duplicate-code errors from the backend', async () => {
  vi.mocked(eventApi.create).mockRejectedValue(new Error('Event code already exists'))
  mount()
  await screen.findByText('Jazz Night')
  fireEvent.click(screen.getByRole('button', { name: /new event/i }))
  for (const [label, value] of [['Event code', 'JAZZ-1'], ['Event name', 'Other Show'], ['Venue', 'Hall'], ['Category', 'Music'], ['Date and time', '2030-02-01T20:00'], ['Ticket price', '10.00'], ['Available seats', '5']]) fireEvent.change(screen.getByLabelText(label), { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: /create event/i }))
  expect(await screen.findByText('Event code already exists')).toBeInTheDocument()
})

it('keeps the edit dialog open when saving fails and allows retry', async () => {
  vi.mocked(eventApi.update).mockRejectedValueOnce(new Error('Event code already exists')).mockResolvedValue(event)
  mount()
  await screen.findByText('Jazz Night')
  fireEvent.click(screen.getByRole('button', { name: /edit jazz night/i }))
  fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Event code already exists')
  expect(screen.getByRole('dialog', { name: /edit event/i })).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /save changes/i }))
  await waitFor(() => expect(eventApi.update).toHaveBeenCalledTimes(2))
})

it('reports seat and deletion failures without losing the event', async () => {
  vi.mocked(eventApi.addSeats).mockRejectedValue(new Error('Seat count exceeds supported limit'))
  vi.mocked(eventApi.remove).mockRejectedValue(new Error('Deletion unavailable'))
  mount()
  await screen.findByText('Jazz Night')
  fireEvent.click(screen.getByRole('button', { name: /add seats for jazz night/i }))
  fireEvent.change(screen.getByLabelText('Additional seats'), { target: { value: '2' } })
  fireEvent.click(screen.getByRole('button', { name: /confirm seats/i }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Seat count exceeds supported limit')
  fireEvent.click(screen.getByRole('button', { name: /close dialog/i }))
  fireEvent.click(screen.getByRole('button', { name: /delete jazz night/i }))
  fireEvent.click(screen.getByRole('button', { name: /delete event/i }))
  expect(await screen.findByText('Deletion unavailable')).toBeInTheDocument()
  expect(screen.getByText('Jazz Night')).toBeInTheDocument()
})

it('shows empty or failed loading states', async () => {
  vi.mocked(eventApi.list).mockResolvedValue([])
  const view = mount()
  expect(screen.getByTestId('admin-loading')).toBeInTheDocument()
  expect(await screen.findByText(/no events yet/i)).toBeInTheDocument()
  view.unmount()
  vi.mocked(eventApi.list).mockRejectedValue(new Error('Network unavailable'))
  mount()
  expect(await screen.findByText('Network unavailable')).toBeInTheDocument()
})
