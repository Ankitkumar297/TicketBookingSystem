export type Role = 'user' | 'admin'
export interface User { id: string; email: string; role: Role }
export interface LoginResult { access_token: string; token_type: 'bearer'; user: User }
export interface Event {
  id: string
  code: string
  name: string
  venue: string
  category: string
  starts_at: string
  ticket_price: string
  available_seats: number
}
export interface Booking {
  id: string
  user_id: string
  event_id: string
  quantity: number
  total_price: string
  booked_at: string
  status: 'confirmed' | 'cancelled'
}
export interface BookingHistory extends Booking {
  event: Pick<Event, 'code' | 'name' | 'venue' | 'category' | 'starts_at'>
}
export interface EventInput extends Omit<Event, 'id'> {}
export type EventFilters = Partial<Record<'name' | 'venue' | 'category' | 'date_from' | 'date_to' | 'price_min' | 'price_max', string>>
