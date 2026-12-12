import { useState } from 'react'
import { ArrowUpRight, CalendarDays, MapPin, Minus, Plus, Ticket } from 'lucide-react'
import type { Event } from '../api/types'
import { displayAmount, totalAmount } from '../utils/money'

export function EventCard({ event, onBook, booking }: { event: Event; onBook: (quantity: number) => void; booking: boolean }) {
  const [quantity, setQuantity] = useState('1')
  const validQuantity = /^[1-9]\d*$/.test(quantity) && Number(quantity) <= event.available_seats
  const started = new Date(event.starts_at).getTime() <= Date.now()
  const soldOut = event.available_seats === 0
  const date = new Date(event.starts_at)
  const dateText = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(date)
  const timeText = new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(date)
  return <article className="event-card">
    <div className="event-visual" data-category={event.category.toLowerCase()}><span className="event-visual-kicker">GATHERLINE PRESENTS</span><span className="event-visual-category">{event.category}</span><span className="event-visual-mark" aria-hidden="true" /><span className="event-visual-number">{date.toLocaleDateString('en', { day: '2-digit' })}</span><span className="event-visual-month">{date.toLocaleDateString('en', { month: 'short' }).toUpperCase()}</span><span className="event-visual-arrow"><ArrowUpRight size={20} /></span></div>
    <div className="event-body"><div className="event-meta"><span className="category-pill">{event.category}</span><span className="event-code">{event.code}</span></div><h3>{event.name}</h3><div className="event-details"><span><MapPin size={16} />{event.venue}</span><span><CalendarDays size={16} />{dateText} · {timeText}</span></div><div className="event-separator" /><div className="event-price-row"><div><span className="event-price">{displayAmount(event.ticket_price)}</span><span className="per-ticket"> / ticket</span></div><span className={soldOut ? 'seats-left sold-out' : 'seats-left'}>{soldOut ? 'Sold out' : `${event.available_seats} seats left`}</span></div>
    {!soldOut && !started && <div className="booking-controls"><label htmlFor={`qty-${event.id}`}>Tickets for {event.name}</label><div className="quantity-control"><button aria-label={`Remove ticket for ${event.name}`} type="button" onClick={() => setQuantity(String(Math.max(1, Number(quantity) - 1)))}><Minus size={15} /></button><input id={`qty-${event.id}`} type="number" min="1" max={event.available_seats} step="1" value={quantity} onChange={change => setQuantity(change.target.value)} /><button aria-label={`Add ticket for ${event.name}`} type="button" onClick={() => setQuantity(String(Math.min(event.available_seats, Number(quantity) + 1)))}><Plus size={15} /></button></div><span className="booking-total">Total <strong>{validQuantity ? totalAmount(event.ticket_price, Number(quantity)) : '—'}</strong></span></div>}
    <button className="button button-dark full book-button" type="button" aria-label={soldOut ? 'Sold out' : started ? 'Event started' : booking ? 'Booking…' : `Book ${event.name}`} disabled={soldOut || started || booking || !validQuantity} onClick={() => onBook(Number(quantity))}>{soldOut ? 'Sold out' : started ? 'Event started' : booking ? 'Booking…' : 'Book tickets'} {!soldOut && !started && <Ticket size={16} />}</button>
    </div>
  </article>
}
