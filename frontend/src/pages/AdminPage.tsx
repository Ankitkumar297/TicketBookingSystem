import { useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, MapPin, Pencil, Plus, Trash2, X } from 'lucide-react'
import { apiError, eventApi } from '../api'
import type { Event, EventInput } from '../api/types'
import { displayAmount } from '../utils/money'
import { useDialogKeyboard } from '../components/useDialogKeyboard'

const blank = { code: '', name: '', venue: '', category: '', starts_at: '', ticket_price: '', available_seats: '' }
type EventForm = typeof blank
function localDateTime(value: string) {
  const date = new Date(value)
  const part = (number: number) => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}T${part(date.getHours())}:${part(date.getMinutes())}`
}

export function AdminPage() {
  const queryClient = useQueryClient()
  const events = useQuery({ queryKey: ['events', 'admin'], queryFn: eventApi.list })
  const [form, setForm] = useState<EventForm>(blank)
  const [editing, setEditing] = useState<Event | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [deleting, setDeleting] = useState<Event | null>(null)
  const [adding, setAdding] = useState<Event | null>(null)
  const [seatCount, setSeatCount] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ text: string; kind: 'success' | 'error' } | null>(null)

  function openCreate() { setEditing(null); setForm(blank); setError(''); setFormOpen(true) }
  function openEdit(event: Event) { setEditing(event); setForm({ code: event.code, name: event.name, venue: event.venue, category: event.category, starts_at: localDateTime(event.starts_at), ticket_price: displayAmount(event.ticket_price), available_seats: String(event.available_seats) }); setError(''); setFormOpen(true) }
  async function refresh() { await queryClient.invalidateQueries({ queryKey: ['events'] }) }

  async function save(event: FormEvent) {
    event.preventDefault()
    const seats = Number(form.available_seats)
    if (!Number.isInteger(seats) || seats < 0) { setError('Available seats must be a whole number of zero or more.'); return }
    if (Number(form.ticket_price) < 0 || !Number.isFinite(Number(form.ticket_price))) { setError('Ticket price must be zero or more.'); return }
    const start = new Date(form.starts_at)
    if (Number.isNaN(start.getTime()) || start.getTime() <= Date.now()) { setError('Choose a future date and time.'); return }
    const payload: EventInput = { code: form.code.trim(), name: form.name.trim(), venue: form.venue.trim(), category: form.category.trim(), starts_at: start.toISOString(), ticket_price: form.ticket_price, available_seats: seats }
    setBusy(true); setError('')
    try {
      if (editing) await eventApi.update(editing.id, payload)
      else await eventApi.create(payload)
      setFormOpen(false); setNotice({ text: editing ? 'Event updated.' : 'Event created.', kind: 'success' }); await refresh()
    } catch (cause) { setError(apiError(cause)) }
    finally { setBusy(false) }
  }

  async function remove() {
    if (!deleting || busy) return
    setBusy(true)
    try { await eventApi.remove(deleting.id); setNotice({ text: 'Event deleted.', kind: 'success' }); setDeleting(null); await refresh() }
    catch (cause) { setNotice({ text: apiError(cause), kind: 'error' }); setDeleting(null) }
    finally { setBusy(false) }
  }

  async function addSeats(event: FormEvent) {
    event.preventDefault()
    const quantity = Number(seatCount)
    if (!adding || !Number.isInteger(quantity) || quantity <= 0) { setError('Enter a positive whole number of seats.'); return }
    setBusy(true); setError('')
    try { await eventApi.addSeats(adding.id, quantity); setNotice({ text: 'Seats added.', kind: 'success' }); setAdding(null); setSeatCount(''); await refresh() }
    catch (cause) { setError(apiError(cause)) }
    finally { setBusy(false) }
  }
  const dialog = useDialogKeyboard(formOpen || Boolean(adding) || Boolean(deleting), () => { if (!busy) { setFormOpen(false); setAdding(null); setDeleting(null) } })

  return <section className="admin-page"><div className="page-intro admin-intro"><div><span className="eyebrow">BEHIND THE SCENES</span><h1>Event control<span className="accent-dot">.</span></h1><p>Make the moments happen. Manage your events and availability here.</p></div><button className="button button-primary" onClick={openCreate}><Plus size={18} /> New event</button></div>
    {notice && <div className={`toast ${notice.kind}`} role="status"><span>{notice.text}</span><button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button></div>}
    <div className="admin-section-title"><h2>Upcoming events</h2><span>{events.data ? `${events.data.length} ${events.data.length === 1 ? 'event' : 'events'}` : '—'}</span></div>
    {events.isPending ? <div className="admin-list" data-testid="admin-loading">{[1, 2, 3].map(item => <div className="admin-event-row skeleton-card" key={item}><div className="skeleton-lines"><span /><span /></div></div>)}</div> : events.isError ? <div className="state-card"><span className="state-icon">!</span><h2>Couldn’t load events</h2><p>{apiError(events.error)}</p><button className="button button-dark" onClick={() => void events.refetch()}>Try again</button></div> : events.data.length === 0 ? <div className="state-card"><CalendarDays size={38} /><h2>No events yet</h2><p>Create your first event to get things started.</p><button className="button button-dark" onClick={openCreate}>Create an event</button></div> : <div className="admin-list">{events.data.map(event => <article className="admin-event-row" key={event.id}><div className="admin-event-date"><strong>{new Date(event.starts_at).toLocaleDateString('en', { day: '2-digit' })}</strong><span>{new Date(event.starts_at).toLocaleDateString('en', { month: 'short' }).toUpperCase()}</span></div><div className="admin-event-main"><div className="admin-event-kicker"><span className="category-pill">{event.category}</span><span className="event-code">{event.code}</span></div><h3>{event.name}</h3><p><MapPin size={15} /> {event.venue} <span>·</span> {new Date(event.starts_at).toLocaleString('en', { dateStyle: 'medium', timeStyle: 'short' })}</p></div><div className="admin-event-availability"><strong>{event.available_seats}</strong><span>seats left</span><small>{displayAmount(event.ticket_price)} / ticket</small></div><div className="admin-event-actions"><button type="button" onClick={() => openEdit(event)} aria-label={`Edit ${event.name}`} title="Edit event"><Pencil size={17} /></button><button type="button" onClick={() => { setAdding(event); setSeatCount(''); setError('') }} aria-label={`Add seats for ${event.name}`} title="Add seats"><Plus size={18} /></button><button type="button" className="danger-icon" onClick={() => setDeleting(event)} aria-label={`Delete ${event.name}`} title="Delete event"><Trash2 size={17} /></button></div></article>)}</div>}
    {formOpen && <div className="dialog-backdrop"><div className="form-dialog" ref={dialog.ref} onKeyDown={dialog.onKeyDown} role="dialog" aria-modal="true" aria-labelledby="event-form-title"><button className="dialog-close" onClick={() => setFormOpen(false)} aria-label="Close dialog" disabled={busy}><X size={20} /></button><span className="eyebrow">{editing ? 'FINE-TUNE THE DETAILS' : 'BRING SOMETHING TO LIFE'}</span><h2 id="event-form-title">{editing ? 'Edit event' : 'Create an event'}</h2><form onSubmit={save} className="event-form"><label>Event code<input required maxLength={64} value={form.code} onChange={change => setForm({ ...form, code: change.target.value })} placeholder="e.g. JAZZ-2026" /></label><label>Event name<input required maxLength={200} value={form.name} onChange={change => setForm({ ...form, name: change.target.value })} placeholder="Give it a memorable name" /></label><label>Venue<input required maxLength={200} value={form.venue} onChange={change => setForm({ ...form, venue: change.target.value })} placeholder="Where is it happening?" /></label><label>Category<input required maxLength={100} value={form.category} onChange={change => setForm({ ...form, category: change.target.value })} placeholder="Music, arts, food…" /></label><label>Date and time<input required type="datetime-local" value={form.starts_at} onChange={change => setForm({ ...form, starts_at: change.target.value })} /></label><label>Ticket price<input required type="number" min="0" step="0.01" value={form.ticket_price} onChange={change => setForm({ ...form, ticket_price: change.target.value })} placeholder="0.00" /></label><label>Available seats<input required type="number" min="0" step="1" value={form.available_seats} onChange={change => setForm({ ...form, available_seats: change.target.value })} placeholder="0" /></label>{error && <div className="form-alert" role="alert">{error}</div>}<div className="dialog-actions"><button type="button" className="button button-quiet" onClick={() => setFormOpen(false)} disabled={busy}>Cancel</button><button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create event'}</button></div></form></div></div>}
    {adding && <div className="dialog-backdrop"><div className="confirm-dialog" ref={dialog.ref} onKeyDown={dialog.onKeyDown} role="dialog" aria-modal="true" aria-labelledby="seats-title"><button className="dialog-close" onClick={() => setAdding(null)} aria-label="Close dialog" disabled={busy}><X size={20} /></button><span className="dialog-icon"><Plus size={24} /></span><h2 id="seats-title">Add more seats</h2><p>Increase availability for <strong>{adding.name}</strong>. Currently {adding.available_seats} seats remain.</p><form onSubmit={addSeats}><label className="single-field">Additional seats<input type="number" min="1" step="1" required value={seatCount} onChange={change => setSeatCount(change.target.value)} placeholder="How many?" /></label>{error && <div className="form-alert" role="alert">{error}</div>}<div className="dialog-actions"><button type="button" className="button button-quiet" onClick={() => setAdding(null)} disabled={busy}>Cancel</button><button type="submit" className="button button-primary" disabled={busy}>{busy ? 'Adding…' : 'Confirm seats'}</button></div></form></div></div>}
    {deleting && <div className="dialog-backdrop"><div className="confirm-dialog" ref={dialog.ref} onKeyDown={dialog.onKeyDown} role="dialog" aria-modal="true" aria-labelledby="delete-title"><button className="dialog-close" onClick={() => setDeleting(null)} aria-label="Close dialog" disabled={busy}><X size={20} /></button><span className="dialog-icon danger"><Trash2 size={24} /></span><h2 id="delete-title">Delete this event?</h2><p><strong>{deleting.name}</strong> will disappear from discovery. Existing bookings will remain in guests’ history.</p><div className="dialog-actions"><button className="button button-quiet" onClick={() => setDeleting(null)} disabled={busy}>Keep event</button><button className="button button-danger" onClick={remove} disabled={busy}>{busy ? 'Deleting…' : 'Delete event'}</button></div></div></div>}
  </section>
}
