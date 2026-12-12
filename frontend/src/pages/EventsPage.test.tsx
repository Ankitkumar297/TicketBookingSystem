import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EventsPage } from './EventsPage'
import { eventApi } from '../api'
import type { Event } from '../api/types'

vi.mock('../api', () => ({
  eventApi: { list: vi.fn(), search: vi.fn(), book: vi.fn() },
  apiError: (error: Error) => error.message,
}))

const future = new Date(Date.now() + 86400000 * 5).toISOString()
const event: Event = { id: 'e1', code: 'JAZZ-1', name: 'Jazz Night', venue: 'City Hall', category: 'Music', starts_at: future, ticket_price: '25.50', available_seats: 3 }

function mount() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><EventsPage /></QueryClientProvider>)
}
beforeEach(() => { vi.clearAllMocks(); vi.mocked(eventApi.list).mockResolvedValue([event]); vi.mocked(eventApi.search).mockResolvedValue([event]) })
afterEach(cleanup)

it('shows upcoming events and applies combined filters then resets', async () => {
  mount()
  expect(await screen.findByText('Jazz Night')).toBeInTheDocument()
  expect(screen.getByText('JAZZ-1')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Event name'), { target: { value: 'Jazz' } })
  fireEvent.change(screen.getByLabelText('Venue'), { target: { value: 'City' } })
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Music' } })
  fireEvent.change(screen.getByLabelText('Min price'), { target: { value: '20' } })
  fireEvent.click(screen.getByRole('button', { name: /apply filters/i }))
  await waitFor(() => expect(eventApi.search).toHaveBeenCalledWith(expect.objectContaining({ name: 'Jazz', venue: 'City', category: 'Music', price_min: '20' })))
  fireEvent.click(screen.getByRole('button', { name: /reset filters/i }))
  await waitFor(() => expect(eventApi.list).toHaveBeenCalledTimes(2))
})

it('calculates total and confirms a booking', async () => {
  vi.mocked(eventApi.book).mockResolvedValue({ id: 'b1', user_id: 'u1', event_id: 'e1', quantity: 2, total_price: '51.00', booked_at: new Date().toISOString(), status: 'confirmed' })
  mount()
  await screen.findByText('Jazz Night')
  fireEvent.change(screen.getByLabelText('Tickets for Jazz Night'), { target: { value: '2' } })
  expect(screen.getByText('51.00')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /book jazz night/i }))
  expect(screen.getByRole('dialog', { name: /review your booking/i })).toBeInTheDocument()
  expect(eventApi.book).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }))
  expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument()
  await waitFor(() => expect(eventApi.list).toHaveBeenCalledTimes(2))
})

it('requires confirmation and lets the user dismiss a booking with Escape', async () => {
  mount()
  await screen.findByText('Jazz Night')
  const bookButton = screen.getByRole('button', { name: /book jazz night/i })
  bookButton.focus()
  fireEvent.click(bookButton)
  expect(screen.getByRole('dialog', { name: /review your booking/i })).toHaveTextContent('25.50')
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(bookButton).toHaveFocus()
  expect(eventApi.book).not.toHaveBeenCalled()
})

it('reveals optional date and price filters on request', async () => {
  mount()
  await screen.findByText('Jazz Night')
  expect(screen.getByRole('button', { name: /more filters/i })).toBeInTheDocument()
  expect(screen.getByLabelText('From date')).not.toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: /more filters/i }))
  expect(screen.getByLabelText('From date')).toBeVisible()
})

it('disables sold-out and started events and shows booking conflicts', async () => {
  const soldOut = { ...event, id: 'e2', name: 'Sold Out Show', available_seats: 0 }
  const started = { ...event, id: 'e3', name: 'Started Show', starts_at: new Date(Date.now() - 60000).toISOString() }
  vi.mocked(eventApi.list).mockResolvedValue([event, soldOut, started])
  vi.mocked(eventApi.book).mockRejectedValue(new Error('Insufficient seats'))
  mount()
  await screen.findByText('Sold Out Show')
  expect(screen.getByRole('button', { name: /sold out/i })).toBeDisabled()
  expect(screen.getByRole('button', { name: /event started/i })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: /book jazz night/i }))
  fireEvent.click(screen.getByRole('button', { name: /confirm booking/i }))
  expect(await screen.findByText('Insufficient seats')).toBeInTheDocument()
})

it('shows loading, empty and error states', async () => {
  vi.mocked(eventApi.list).mockResolvedValue([])
  const view = mount()
  expect(screen.getByTestId('events-loading')).toBeInTheDocument()
  expect(await screen.findByText(/no events found/i)).toBeInTheDocument()
  view.unmount()
  vi.mocked(eventApi.list).mockRejectedValue(new Error('Network unavailable'))
  mount()
  expect(await screen.findByText('Network unavailable')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
})

it('rejects reversed date and price ranges before requesting search', async () => {
  mount()
  await screen.findByText('Jazz Night')
  fireEvent.change(screen.getByLabelText('From date'), { target: { value: '2030-04-02' } })
  fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2030-04-01' } })
  fireEvent.click(screen.getByRole('button', { name: /apply filters/i }))
  expect(screen.getByRole('alert')).toHaveTextContent('start date')
  expect(eventApi.search).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('To date'), { target: { value: '2030-04-03' } })
  fireEvent.change(screen.getByLabelText('Min price'), { target: { value: '100' } })
  fireEvent.change(screen.getByLabelText('Max price'), { target: { value: '50' } })
  fireEvent.click(screen.getByRole('button', { name: /apply filters/i }))
  expect(screen.getByRole('alert')).toHaveTextContent('Minimum price')
  expect(eventApi.search).not.toHaveBeenCalled()
})
