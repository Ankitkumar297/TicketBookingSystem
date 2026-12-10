import uuid
from datetime import datetime
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db
from app.models import Event, User
from app.services import booking_service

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


class BookingEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    code: str
    name: str
    venue: str
    category: str
    starts_at: datetime


class BookingHistoryResponse(BookingResponse):
    event: BookingEventResponse


@event_router.post("/{event_id}/book", response_model=BookingResponse, status_code=status.HTTP_201_CREATED)
def book_event(
    event_id: uuid.UUID,
    payload: BookingInput,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    try:
        return booking_service.book(db, event_id, user.id, payload.quantity)
    except booking_service.BookingFailure as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from None


@booking_router.get("/me", response_model=list[BookingHistoryResponse])
def my_bookings(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return [
        BookingHistoryResponse(**BookingResponse.model_validate(booking).model_dump(), event=BookingEventResponse.model_validate(event))
        for booking, event in booking_service.bookings_for_user(db, user.id)
    ]


@booking_router.post("/{booking_id}/cancel", response_model=BookingResponse)
def cancel_booking(booking_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    try:
        return booking_service.cancel(db, booking_id, user.id)
    except booking_service.BookingFailure as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.detail) from None
