import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import Booking, Event, User

event_router = APIRouter(prefix="/api/events", tags=["bookings"])
booking_router = APIRouter(prefix="/api/bookings", tags=["bookings"])


class BookingInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    quantity: Annotated[StrictInt, Field(gt=0)]


class BookingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    user_id: uuid.UUID
    event_id: uuid.UUID
    quantity: int
    total_price: Decimal
    booked_at: datetime
    status: str


@event_router.post("/{event_id}/book", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
def book_event(
    event_id: uuid.UUID,
    payload: BookingInput,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    event = db.scalar(select(Event).where(Event.id == event_id, Event.deleted_at.is_(None)).with_for_update())
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    if event.starts_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="Event has started")
    if event.available_seats < payload.quantity:
        raise HTTPException(status_code=409, detail="Insufficient seats")
    event.available_seats -= payload.quantity
    booking = Booking(
        user_id=user.id,
        event_id=event.id,
        quantity=payload.quantity,
        total_price=event.ticket_price * payload.quantity,
        status="confirmed",
    )
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking


@booking_router.get("/me", response_model=list[BookingResponse])
def my_bookings(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    bookings = db.scalars(select(Booking).where(Booking.user_id == user.id).order_by(Booking.booked_at.desc())).all()
    return bookings


@booking_router.post("/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking(booking_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    booking = db.scalar(select(Booking).where(Booking.id == booking_id, Booking.user_id == user.id).with_for_update())
    if booking is None:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.status != "confirmed":
        raise HTTPException(status_code=409, detail="Booking already cancelled")
    event = db.scalar(select(Event).where(Event.id == booking.event_id).with_for_update())
    if event.starts_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="Event has started")
    event.available_seats += booking.quantity
    booking.status = "cancelled"
    db.commit()
    db.refresh(booking)
    return booking
