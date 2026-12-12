from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from decimal import Decimal
import uuid

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import SessionLocal
from app.main import app
from app.models import Event, User
from app.security import create_access_token, hash_password

client = TestClient(app)


def make_event(admin_headers, seats=2, price="20.00"):
    response = client.post("/api/events", headers=admin_headers, json={
        "code": str(uuid.uuid4()), "name": "Concert", "venue": "Arena", "category": "Music",
        "starts_at": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
        "ticket_price": price, "available_seats": seats,
    })
    assert response.status_code == 201
    return response.json()["id"]


def seats_left(event_id):
    with SessionLocal() as db:
        return db.get(Event, uuid.UUID(event_id)).available_seats


def test_book_snapshot_list_and_cancel(admin_headers, user_headers):
    event_id = make_event(admin_headers, price="12.50")
    assert client.post(f"/api/events/{event_id}/book", json={"quantity": 2}).status_code == 401
    booked = client.post(f"/api/events/{event_id}/book", json={"quantity": 2}, headers=user_headers)
    assert booked.status_code == 201
    booking = booked.json()
    assert booking["status"] == "confirmed"
    assert Decimal(booking["total_price"]) == Decimal("25.00")
    assert booking["booked_at"]
    assert seats_left(event_id) == 0
    assert client.put(f"/api/events/{event_id}", json={"ticket_price": "99.00"}, headers=admin_headers).status_code == 200
    mine = client.get("/api/bookings/me", headers=user_headers)
    assert mine.status_code == 200
    assert len(mine.json()) == 1
    assert Decimal(mine.json()[0]["total_price"]) == Decimal("25.00")
    assert mine.json()[0]["event"]["name"] == "Concert"
    assert mine.json()[0]["event"]["venue"] == "Arena"
    cancelled = client.post(f"/api/bookings/{booking['id']}/cancel", headers=user_headers)
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"
    assert seats_left(event_id) == 2
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=user_headers).status_code == 409
    assert seats_left(event_id) == 2


def test_booking_rejects_invalid_quantity_insufficient_seats_and_started_event(admin_headers, user_headers):
    event_id = make_event(admin_headers, seats=1)
    for quantity in [0, -1, 1.5, True, "1"]:
        assert client.post(f"/api/events/{event_id}/book", json={"quantity": quantity}, headers=user_headers).status_code == 422
    assert client.post(f"/api/events/{event_id}/book", json={"quantity": 2}, headers=user_headers).status_code == 409
    assert seats_left(event_id) == 1
    with SessionLocal() as db:
        event = db.get(Event, uuid.UUID(event_id))
        event.starts_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()
    assert client.post(f"/api/events/{event_id}/book", json={"quantity": 1}, headers=user_headers).status_code == 409
    assert seats_left(event_id) == 1


def test_only_owner_cancels_and_deleted_event_preserves_booking(admin_headers, user_headers):
    event_id = make_event(admin_headers, seats=1)
    booked = client.post(f"/api/events/{event_id}/book", json={"quantity": 1}, headers=user_headers).json()
    with SessionLocal() as db:
        other = User(email="other@example.com", password_hash=hash_password("other-secret-123"), role="user")
        db.add(other)
        db.commit()
        other_headers = {"Authorization": f"Bearer {create_access_token(str(other.id))}"}
    assert client.post(f"/api/bookings/{booked['id']}/cancel", headers=other_headers).status_code == 404
    assert seats_left(event_id) == 0
    assert client.delete(f"/api/events/{event_id}", headers=admin_headers).status_code == 204
    history = client.get("/api/bookings/me", headers=user_headers).json()[0]
    assert history["event_id"] == event_id
    assert history["event"]["name"] == "Concert"
    assert client.post(f"/api/bookings/{booked['id']}/cancel", headers=user_headers).status_code == 200
    assert seats_left(event_id) == 1


def test_concurrent_booking_never_oversells(admin_headers, user_headers):
    event_id = make_event(admin_headers, seats=1)

    def book(_):
        return TestClient(app).post(f"/api/events/{event_id}/book", json={"quantity": 1}, headers=user_headers).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(book, range(2)))
    assert sorted(statuses) == [201, 409]
    assert seats_left(event_id) == 0


def test_concurrent_cancellation_restores_once(admin_headers, user_headers):
    event_id = make_event(admin_headers, seats=1)
    booking_id = client.post(f"/api/events/{event_id}/book", json={"quantity": 1}, headers=user_headers).json()["id"]

    def cancel(_):
        return TestClient(app).post(f"/api/bookings/{booking_id}/cancel", headers=user_headers).status_code

    with ThreadPoolExecutor(max_workers=2) as pool:
        statuses = list(pool.map(cancel, range(2)))
    assert sorted(statuses) == [200, 409]
    assert seats_left(event_id) == 1


def test_cancellation_after_event_start_preserves_seats(admin_headers, user_headers):
    event_id = make_event(admin_headers, seats=1)
    booking_id = client.post(f"/api/events/{event_id}/book", json={"quantity": 1}, headers=user_headers).json()["id"]
    with SessionLocal() as db:
        event = db.get(Event, uuid.UUID(event_id))
        event.starts_at = datetime.now(timezone.utc) - timedelta(seconds=1)
        db.commit()
    assert client.post(f"/api/bookings/{booking_id}/cancel", headers=user_headers).status_code == 409
    assert seats_left(event_id) == 0


def test_booking_total_overflow_is_rejected_without_deducting_seats(admin_headers, user_headers):
    event_id = make_event(admin_headers, seats=2, price="9999999999.99")
    response = client.post(f"/api/events/{event_id}/book", json={"quantity": 2}, headers=user_headers)
    assert response.status_code == 422
    assert seats_left(event_id) == 2
    assert client.get("/api/bookings/me", headers=user_headers).json() == []


def test_admin_cannot_exhaust_integer_capacity_needed_for_cancellation(admin_headers, user_headers):
    event_id = make_event(admin_headers, seats=2)
    booking_id = client.post(f"/api/events/{event_id}/book", json={"quantity": 1}, headers=user_headers).json()["id"]
    assert seats_left(event_id) == 1
    updated = client.put(f"/api/events/{event_id}", json={"available_seats": 2_147_483_647}, headers=admin_headers)
    assert updated.status_code == 422
    added = client.post(f"/api/events/{event_id}/add-seats", json={"quantity": 2_147_483_647}, headers=admin_headers)
    assert added.status_code == 422
    assert seats_left(event_id) == 1
    assert client.post(f"/api/bookings/{booking_id}/cancel", headers=user_headers).status_code == 200
    assert seats_left(event_id) == 2
