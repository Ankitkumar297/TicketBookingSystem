from datetime import datetime, timedelta, timezone
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.db import SessionLocal, engine
from app.main import app
from app.models import Booking, Event, User
from app.security import hash_password


def test_postgresql_rejects_invalid_event_and_booking_rows(db_schema):
    with SessionLocal() as db:
        user = User(email="constraints@example.com", password_hash=hash_password("a-long-password"), role="user")
        db.add(user)
        db.flush()
        event = Event(code="CONSTRAINT", name="Show", venue="Hall", category="Music", starts_at=datetime.now(timezone.utc) + timedelta(days=1), ticket_price=Decimal("1.00"), available_seats=-1)
        db.add(event)
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        assert db.scalar(select(Event).where(Event.code == "CONSTRAINT")) is None

    with SessionLocal() as db:
        user = User(email="constraints@example.com", password_hash=hash_password("a-long-password"), role="user")
        event = Event(code="CONSTRAINT", name="Show", venue="Hall", category="Music", starts_at=datetime.now(timezone.utc) + timedelta(days=1), ticket_price=Decimal("1.00"), available_seats=1)
        db.add_all([user, event])
        db.flush()
        db.add(Booking(user_id=user.id, event_id=event.id, quantity=0, total_price=Decimal("0.00")))
        with pytest.raises(IntegrityError):
            db.commit()
        db.rollback()
        assert db.scalar(select(Event).where(Event.code == "CONSTRAINT")) is None


def test_failed_booking_insert_rolls_back_seat_deduction(admin_headers, user_headers):
    client = TestClient(app)
    created = client.post("/api/events", headers=admin_headers, json={
        "code": "ROLLBACK", "name": "Show", "venue": "Hall", "category": "Music",
        "starts_at": (datetime.now(timezone.utc) + timedelta(days=1)).isoformat(),
        "ticket_price": "1.00", "available_seats": 1,
    })
    event_id = created.json()["id"]
    with engine.begin() as connection:
        connection.execute(text("CREATE OR REPLACE FUNCTION reject_booking() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced insert failure'; END $$"))
        connection.execute(text("CREATE TRIGGER reject_booking_insert BEFORE INSERT ON bookings FOR EACH ROW EXECUTE FUNCTION reject_booking()"))
    with pytest.raises(Exception, match="forced insert failure"):
        client.post(f"/api/events/{event_id}/book", headers=user_headers, json={"quantity": 1})
    with SessionLocal() as db:
        assert db.scalar(select(Event.available_seats).where(Event.code == "ROLLBACK")) == 1
