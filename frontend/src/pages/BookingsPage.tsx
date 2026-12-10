import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, MapPin, Ticket, X } from 'lucide-react'
import { apiError, bookingApi } from '../api'
import type { BookingHistory } from '../api/types'
import { displayAmount } from '../utils/money'
import { useDialogKeyboard } from '../components/useDialogKeyboard'

export function BookingsPage() {
  const queryClient = useQueryClient()
  const bookings = useQuery({ queryKey: ['bookings'], queryFn: bookingApi.mine })
  const [pendingCancel, setPendingCancel] = useState<BookingHistory | null>(null)
  const [notice, setNotice] = useState<{ text: string; kind: 'success' | 'error' } | null>(null)
  const cancellation = useMutation({ mutationFn: bookingApi.cancel, onSuccess: () => { setPendingCancel(null); setNotice({ text: 'Booking cancelled. Your seats have been released.', kind: 'success' }); void queryClient.invalidateQueries({ queryKey: ['bookings'] }); void queryClient.invalidateQueries({ queryKey: ['events'] }) }, onError: cause => { setPendingCancel(null); setNotice({ text: apiError(cause), kind: 'error' }); void queryClient.invalidateQueries({ queryKey: ['bookings'] }) } })
  const dialog = useDialogKeyboard(Boolean(pendingCancel), () => { if (!cancellation.isPending) setPendingCancel(null) })

  return <section className="bookings-page"><div className="page-intro"><span className="eyebrow">YOUR PLACES, YOUR PLANS</span><h1>Your tickets<span className="accent-dot">.</span></h1><p>Everything you’ve said yes to, all in one place.</p></div>
    {notice && <div className={`toast ${notice.kind}`} role="status"><span>{notice.text}</span><button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button></div>}
    {bookings.isPending ? <div className="booking-list" data-testid="bookings-loading">{[1, 2].map(item => <div className="booking-row skeleton-card" key={item}><div className="skeleton-lines"><span /><span /><span /></div></div>)}</div> : bookings.isError ? <div className="state-card"><span className="state-icon">!</span><h2>Couldn’t load your bookings</h2><p>{apiError(bookings.error)}</p><button className="button button-dark" onClick={() => void bookings.refetch()}>Try again</button></div> : bookings.data.length === 0 ? <div className="state-card"><Ticket size={38} /><h2>No bookings yet</h2><p>Your next unforgettable experience is just a few clicks away.</p><Link className="button button-dark" to="/events">Discover events <ArrowRight size={17} /></Link></div> : <div className="booking-list">{bookings.data.map(booking => {
      const canCancel = booking.status === 'confirmed' && new Date(booking.event.starts_at).getTime() > Date.now()
      const eventDate = new Date(booking.event.starts_at)
      return <article className={`booking-row ${booking.status}`} key={booking.id}><div className="booking-date-block"><span>{eventDate.toLocaleDateString('en', { month: 'short' }).toUpperCase()}</span><strong>{eventDate.toLocaleDateString('en', { day: '2-digit' })}</strong><small>{eventDate.toLocaleDateString('en', { year: 'numeric' })}</small></div><div className="booking-main"><div className="booking-kicker"><span className="event-code">{booking.event.code}</span><span className={`status-pill ${booking.status}`}>{booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span></div><h2>{booking.event.name}</h2><div className="booking-meta"><span><MapPin size={15} />{booking.event.venue}</span><span><CalendarDays size={15} />{eventDate.toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}</span></div><p className="booking-booked">Booked {new Date(booking.booked_at).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}</p></div><div className="booking-side"><span className="booking-qty">{booking.quantity} {booking.quantity === 1 ? 'ticket' : 'tickets'}</span><strong>{displayAmount(booking.total_price)}</strong>{canCancel && <button className="text-button" disabled={cancellation.isPending} onClick={() => setPendingCancel(booking)}>Cancel booking</button>}</div></article>
    })}</div>}
    {pendingCancel && <div className="dialog-backdrop" onClick={() => !cancellation.isPending && setPendingCancel(null)}><div role="dialog" aria-modal="true" aria-labelledby="cancel-title" className="confirm-dialog" ref={dialog.ref} onClick={event => event.stopPropagation()} onKeyDown={dialog.onKeyDown}><button type="button" className="dialog-close" onClick={() => setPendingCancel(null)} disabled={cancellation.isPending} aria-label="Close dialog"><X size={20} /></button><span className="dialog-icon"><Ticket size={25} /></span><h2 id="cancel-title">Cancel this booking?</h2><p>Your tickets for <strong>{pendingCancel.event.name}</strong> will be cancelled and the seats released. This cannot be undone.</p><div className="dialog-actions"><button className="button button-quiet" onClick={() => setPendingCancel(null)} disabled={cancellation.isPending}>Keep booking</button><button className="button button-danger" disabled={cancellation.isPending} onClick={() => cancellation.mutate(pendingCancel.id)}>{cancellation.isPending ? 'Cancelling…' : 'Yes, cancel'}</button></div></div></div>}
  </section>
}
