import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, RotateCcw, Search, SlidersHorizontal, Ticket } from 'lucide-react'
import { apiError, eventApi } from '../api'
import type { EventFilters } from '../api/types'
import { EventCard } from '../components/EventCard'

const emptyFilters = { name: '', venue: '', category: '', date_from: '', date_to: '', price_min: '', price_max: '' }
type FilterForm = typeof emptyFilters

export function EventsPage() {
  const [draft, setDraft] = useState<FilterForm>(emptyFilters)
  const [applied, setApplied] = useState<EventFilters>({})
  const [filterError, setFilterError] = useState('')
  const [notice, setNotice] = useState<{ text: string; kind: 'success' | 'error' } | null>(null)
  const queryClient = useQueryClient()
  const events = useQuery({ queryKey: ['events', applied], queryFn: () => Object.keys(applied).length ? eventApi.search(applied) : eventApi.list() })
  const booking = useMutation({ mutationFn: ({ id, quantity }: { id: string; quantity: number }) => eventApi.book(id, quantity), onSuccess: () => { setNotice({ text: 'Booking confirmed. Your tickets are ready.', kind: 'success' }); void queryClient.invalidateQueries({ queryKey: ['events'] }); void queryClient.invalidateQueries({ queryKey: ['bookings'] }) }, onError: cause => { setNotice({ text: apiError(cause), kind: 'error' }); void queryClient.invalidateQueries({ queryKey: ['events'] }) } })

  function applyFilters(event: FormEvent) {
    event.preventDefault()
    if (draft.date_from && draft.date_to && draft.date_from > draft.date_to) { setFilterError('The start date must come before the end date.'); return }
    if (draft.price_min && draft.price_max && Number(draft.price_min) > Number(draft.price_max)) { setFilterError('Minimum price must be below maximum price.'); return }
    setFilterError('')
    setApplied(Object.fromEntries(Object.entries(draft).filter(([, value]) => value.trim() !== '')) as EventFilters)
  }

  function resetFilters() { setDraft(emptyFilters); setApplied({}); setFilterError('') }
  const active = Object.keys(applied).length > 0

  return <div className="discovery-page">
    <section className="hero"><div className="hero-copy"><span className="eyebrow light">DISCOVER WHAT'S NEXT <span className="eyebrow-rule" /></span><h1>Find your next <em>moment.</em></h1><p>Good plans start here. Explore upcoming events, find your people, and book your place in the room.</p><a className="hero-link" href="#events-list">Explore events <ArrowRight size={18} /></a></div><div className="hero-art" aria-hidden="true"><span className="hero-art-circle circle-one" /><span className="hero-art-circle circle-two" /><span className="hero-art-ticket"><span>ADMIT ONE</span><strong>BE<br />THERE.</strong><small>THE GOOD STUFF HAPPENS LIVE ↗</small></span></div></section>
    <section className="explore-section" id="events-list"><div className="section-heading"><div><span className="eyebrow">CURATED FOR THE CURIOUS</span><h2>What's happening</h2></div><span className="section-note">Your next great story starts with showing up.</span></div>
      <form className="filters" onSubmit={applyFilters}><div className="filters-title"><SlidersHorizontal size={18} /><span>Find your kind of thing</span></div><div className="filter-grid"><label>Event name<input value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} placeholder="Search events" /></label><label>Venue<input value={draft.venue} onChange={event => setDraft({ ...draft, venue: event.target.value })} placeholder="City or venue" /></label><label>Category<input value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value })} placeholder="Music, arts…" /></label><label>From date<input type="date" value={draft.date_from} onChange={event => setDraft({ ...draft, date_from: event.target.value })} /></label><label>To date<input type="date" value={draft.date_to} onChange={event => setDraft({ ...draft, date_to: event.target.value })} /></label><label>Min price<input type="number" min="0" step="0.01" value={draft.price_min} onChange={event => setDraft({ ...draft, price_min: event.target.value })} placeholder="0.00" /></label><label>Max price<input type="number" min="0" step="0.01" value={draft.price_max} onChange={event => setDraft({ ...draft, price_max: event.target.value })} placeholder="Any" /></label></div>{filterError && <p className="form-alert" role="alert">{filterError}</p>}<div className="filter-actions"><button className="button button-primary" type="submit"><Search size={17} /> Apply filters</button><button className="button button-quiet" type="button" onClick={resetFilters}><RotateCcw size={16} /> Reset filters</button></div></form>
      <div className="results-heading"><div><h3>{active ? 'Search results' : 'Upcoming events'}</h3><p>{events.data ? `${events.data.length} ${events.data.length === 1 ? 'event' : 'events'} to explore` : 'Finding your next moment…'}</p></div>{active && <span className="active-filter-label">FILTERED VIEW</span>}</div>
      {notice && <div className={`toast ${notice.kind}`} role="status"><span>{notice.text}</span><button type="button" onClick={() => setNotice(null)} aria-label="Dismiss notification">×</button></div>}
      {events.isPending ? <div className="event-grid" data-testid="events-loading">{[1, 2, 3].map(item => <div key={item} className="event-card skeleton-card"><div className="skeleton-visual" /><div className="skeleton-lines"><span /><span /><span /></div></div>)}</div> : events.isError ? <div className="state-card"><span className="state-icon">!</span><h3>Couldn’t load events</h3><p>{apiError(events.error)}</p><button className="button button-dark" onClick={() => void events.refetch()}>Try again</button></div> : events.data.length === 0 ? <div className="state-card"><Ticket size={35} /><h3>No events found</h3><p>{active ? 'Try adjusting your filters. There might be something else you’ll love.' : 'New events are on their way. Check back soon.'}</p>{active && <button className="button button-dark" onClick={resetFilters}>Clear filters</button>}</div> : <div className="event-grid">{events.data.map(event => <EventCard key={event.id} event={event} booking={booking.isPending && booking.variables?.id === event.id} onBook={quantity => booking.mutate({ id: event.id, quantity })} />)}</div>}
    </section>
  </div>
}
