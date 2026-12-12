import uuid
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator, model_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.dependencies import get_current_user, get_db, require_admin
from app.models import Booking, Event, User

router = APIRouter(prefix="/api/events", tags=["events"])


class EventInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str = Field(min_length=1, max_length=64)
    name: str = Field(min_length=1, max_length=200)
    venue: str = Field(min_length=1, max_length=200)
    category: str = Field(min_length=1, max_length=100)
    starts_at: datetime
    ticket_price: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    available_seats: Annotated[StrictInt, Field(ge=0, le=2_147_483_647)]

    @field_validator("starts_at")
    @classmethod
    def future_time(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value <= datetime.now(timezone.utc):
            raise ValueError("Event start must be a future timezone-aware timestamp")
        return value

    @field_validator("code", "name", "venue", "category")
    @classmethod
    def nonblank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Must not be blank")
        return value.strip()


class EventUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    code: str | None = Field(default=None, min_length=1, max_length=64)
    name: str | None = Field(default=None, min_length=1, max_length=200)
    venue: str | None = Field(default=None, min_length=1, max_length=200)
    category: str | None = Field(default=None, min_length=1, max_length=100)
    starts_at: datetime | None = None
    ticket_price: Decimal | None = Field(default=None, ge=0, max_digits=12, decimal_places=2)
    available_seats: Annotated[StrictInt, Field(ge=0, le=2_147_483_647)] | None = None

    @model_validator(mode="after")
    def validate_update(self):
        if not self.model_fields_set or any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError("Update requires non-null fields")
        if self.starts_at is not None and (self.starts_at.tzinfo is None or self.starts_at <= datetime.now(timezone.utc)):
            raise ValueError("Event start must be a future timezone-aware timestamp")
        for field in ("code", "name", "venue", "category"):
            value = getattr(self, field)
            if value is not None and not value.strip():
                raise ValueError("Must not be blank")
        return self


class SeatsInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    quantity: Annotated[StrictInt, Field(gt=0, le=2_147_483_647)]


class EventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    code: str
    name: str
    venue: str
    category: str
    starts_at: datetime
    ticket_price: Decimal
    available_seats: int


def active_event(db: Session, event_id: uuid.UUID, lock: bool = False) -> Event:
    query = select(Event).where(Event.id == event_id, Event.deleted_at.is_(None))
    if lock:
        query = query.with_for_update()
    event = db.scalar(query)
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found")
    return event


def ensure_cancellation_capacity(db: Session, event: Event, available_seats: int) -> None:
    confirmed = db.scalar(select(func.coalesce(func.sum(Booking.quantity), 0)).where(Booking.event_id == event.id, Booking.status == "confirmed"))
    if available_seats + confirmed > 2_147_483_647:
        raise HTTPException(status_code=422, detail="Seat count would prevent cancellation restoration")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=EventResponse)
def create_event(payload: EventInput, db: Session = Depends(get_db), _admin: User = Depends(require_admin)):
    event = Event(**payload.model_dump())
    db.add(event)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Event code already exists") from None
    db.refresh(event)
    return event


@router.get("", response_model=list[EventResponse])
def list_events(db: Session = Depends(get_db), _user: User = Depends(get_current_user)):
    return db.scalars(select(Event).where(Event.deleted_at.is_(None), Event.starts_at > datetime.now(timezone.utc)).order_by(Event.starts_at)).all()


@router.get("/search", response_model=list[EventResponse])
def search_events(
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    date_from: date | None = None,
    date_to: date | None = None,
    price_min: Decimal | None = Query(default=None, ge=0),
    price_max: Decimal | None = Query(default=None, ge=0),
    db: Session = Depends(get_db),
    _user: User = Depends(get_current_user),
):
    if date_from and date_to and date_from > date_to:
        raise HTTPException(status_code=422, detail="Invalid date range")
    if price_min is not None and price_max is not None and price_min > price_max:
        raise HTTPException(status_code=422, detail="Invalid price range")
    query = select(Event).where(Event.deleted_at.is_(None), Event.starts_at > datetime.now(timezone.utc))
    if name:
        query = query.where(Event.name.ilike(f"%{name}%"))
    if venue:
        query = query.where(Event.venue.ilike(f"%{venue}%"))
    if category:
        query = query.where(Event.category.ilike(f"%{category}%"))
    if date_from:
        query = query.where(Event.starts_at >= datetime.combine(date_from, time.min, timezone.utc))
    if date_to:
        query = query.where(Event.starts_at < datetime.combine(date_to + timedelta(days=1), time.min, timezone.utc))
    if price_min is not None:
        query = query.where(Event.ticket_price >= price_min)
    if price_max is not None:
        query = query.where(Event.ticket_price <= price_max)
    return db.scalars(query.order_by(Event.starts_at)).all()


@router.put("/{event_id}", response_model=EventResponse)
def update_event(event_id: uuid.UUID, payload: EventUpdate, db: Session = Depends(get_db), _admin: User = Depends(require_admin)):
    event = active_event(db, event_id, lock=True)
    if payload.available_seats is not None:
        ensure_cancellation_capacity(db, event, payload.available_seats)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(event, field, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Event code already exists") from None
    db.refresh(event)
    return event


@router.delete("/{event_id}", status_code=204)
def delete_event(event_id: uuid.UUID, db: Session = Depends(get_db), _admin: User = Depends(require_admin)):
    event = active_event(db, event_id, lock=True)
    event.deleted_at = datetime.now(timezone.utc)
    db.commit()
    return Response(status_code=204)


@router.post("/{event_id}/add-seats", response_model=EventResponse)
def add_seats(event_id: uuid.UUID, payload: SeatsInput, db: Session = Depends(get_db), _admin: User = Depends(require_admin)):
    event = active_event(db, event_id, lock=True)
    if event.starts_at <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="Event has started")
    if event.available_seats + payload.quantity > 2_147_483_647:
        raise HTTPException(status_code=422, detail="Seat count exceeds supported limit")
    ensure_cancellation_capacity(db, event, event.available_seats + payload.quantity)
    event.available_seats += payload.quantity
    db.commit()
    db.refresh(event)
    return event
