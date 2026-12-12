"""Transactional booking operations. Every mutation holds PostgreSQL row locks until commit."""

import uuid
from datetime import datetime, timezone
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Booking, Event


class BookingFailure(Exception):
    def __init__(self, status_code: int, detail: str):
        self.status_code = status_code
        self.detail = detail


def book(db: Session, event_id: uuid.UUID, user_id: uuid.UUID, quantity: int) -> Booking:
    event = db.scalar(select(Event).where(Event.id == event_id, Event.deleted_at.is_(None)).with_for_update())
    if event is None:
        raise BookingFailure(404, "Event not found")
    if event.starts_at <= datetime.now(timezone.utc):
        raise BookingFailure(409, "Event has started")
    if event.available_seats < quantity:
        raise BookingFailure(409, "Insufficient seats")
    if event.ticket_price * quantity > Decimal("9999999999.99"):
        raise BookingFailure(422, "Booking total exceeds supported limit")
    event.available_seats -= quantity
    booking = Booking(
        user_id=user_id,
        event_id=event.id,
        quantity=quantity,
        total_price=event.ticket_price * quantity,
        status="confirmed",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


def bookings_for_user(db: Session, user_id: uuid.UUID) -> list[tuple[Booking, Event]]:
    return list(db.execute(select(Booking, Event).join(Event, Event.id == Booking.event_id).where(Booking.user_id == user_id).order_by(Booking.booked_at.desc())).all())


def cancel(db: Session, booking_id: uuid.UUID, user_id: uuid.UUID) -> Booking:
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.user_id == user_id).with_for_update())
    if booking is None:
        raise BookingFailure(404, "Booking not found")
    if booking.status != "confirmed":
        raise BookingFailure(409, "Booking already cancelled")
    event = db.scalar(select(Event).where(Event.id == booking.event_id).with_for_update())
    if event.starts_at <= datetime.now(timezone.utc):
        raise BookingFailure(409, "Event has started")
    event.available_seats += booking.quantity
    booking.status = "cancelled"
    db.commit()
    db.refresh(booking)
    return booking
