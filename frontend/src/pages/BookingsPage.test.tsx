import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BookingsPage } from './BookingsPage'
import { bookingApi } from '../api'
import type { BookingHistory } from '../api/types'

vi.mock('../api', () => ({ bookingApi: { mine: vi.fn(), cancel: vi.fn() }, apiError: (error: Error) => error.message }))

const future = new Date(Date.now() + 86400000 * 3).toISOString()
const confirmed: BookingHistory = { id: 'b1', user_id: 'u1', event_id: 'e1', quantity: 2, total_price: '51.00', booked_at: new Date().toISOString(), status: 'confirmed', event: { code: 'JAZZ-1', name: 'Jazz Night', venue: 'City Hall', category: 'Music', starts_at: future } }
const cancelled: BookingHistory = { ...confirmed, id: 'b2', status: 'cancelled' }

function mount() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><BookingsPage /></MemoryRouter></QueryClientProvider>) }
beforeEach(() => { vi.clearAllMocks(); vi.mocked(bookingApi.mine).mockResolvedValue([confirmed, cancelled]) })
afterEach(cleanup)

it('shows real booking details and separates statuses', async () => {
  mount()
  expect(await screen.findAllByText('Jazz Night')).toHaveLength(2)
  expect(screen.getAllByText('City Hall')).toHaveLength(2)
  expect(screen.getAllByText('51.00')).toHaveLength(2)
  expect(screen.getByText('Confirmed')).toBeInTheDocument()
  expect(screen.getByText('Cancelled')).toBeInTheDocument()
})

it('confirms cancellation and refreshes booking history', async () => {
  vi.mocked(bookingApi.cancel).mockResolvedValue({ ...confirmed, status: 'cancelled' })
  vi.mocked(bookingApi.mine).mockResolvedValueOnce([confirmed]).mockResolvedValue([cancelled])
  mount()
  await screen.findByText('Jazz Night')
  fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }))
  expect(screen.getByRole('dialog', { name: /cancel this booking/i })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /close dialog/i })).toHaveFocus()
  expect(bookingApi.cancel).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /yes, cancel/i }))
  await waitFor(() => expect(bookingApi.cancel).toHaveBeenCalledTimes(1))
  expect(await screen.findByText(/booking cancelled/i)).toBeInTheDocument()
  await waitFor(() => expect(bookingApi.mine).toHaveBeenCalledTimes(2))
})

it('reports a cancellation conflict and keeps the booking confirmed', async () => {
  vi.mocked(bookingApi.cancel).mockRejectedValue(new Error('Event has started'))
  mount()
  await screen.findAllByText('Jazz Night')
  fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }))
  fireEvent.click(screen.getByRole('button', { name: /yes, cancel/i }))
  expect(await screen.findByText('Event has started')).toBeInTheDocument()
  expect(screen.getByText('Confirmed')).toBeInTheDocument()
})

it('closes the confirmation dialog with Escape', async () => {
  mount()
  await screen.findAllByText('Jazz Night')
  fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }))
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

it('contains keyboard focus within the cancellation dialog', async () => {
  mount()
  await screen.findAllByText('Jazz Night')
  fireEvent.click(screen.getByRole('button', { name: /cancel booking/i }))
  const dialog = screen.getByRole('dialog')
  const close = screen.getByRole('button', { name: /close dialog/i })
  const confirm = screen.getByRole('button', { name: /yes, cancel/i })
  expect(close).toHaveFocus()
  confirm.focus()
  fireEvent.keyDown(dialog, { key: 'Tab' })
  expect(close).toHaveFocus()
  fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true })
  expect(confirm).toHaveFocus()
})

it('blocks cancellation for started or already cancelled bookings', async () => {
  vi.mocked(bookingApi.mine).mockResolvedValue([{ ...confirmed, id: 'past', event: { ...confirmed.event, starts_at: new Date(Date.now() - 60000).toISOString() } }, cancelled])
  mount()
  await screen.findAllByText('Jazz Night')
  expect(screen.queryByRole('button', { name: /cancel booking/i })).not.toBeInTheDocument()
})

it('shows empty and error states', async () => {
  vi.mocked(bookingApi.mine).mockResolvedValue([])
  const view = mount()
  expect(screen.getByTestId('bookings-loading')).toBeInTheDocument()
  expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument()
  view.unmount()
  vi.mocked(bookingApi.mine).mockRejectedValue(new Error('Network unavailable'))
  mount()
  expect(await screen.findByText('Network unavailable')).toBeInTheDocument()
})
