from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def event_payload(code="EVT-1", **changes):
    data = {
        "code": code,
        "name": "Jazz Night",
        "venue": "City Hall",
        "category": "Music",
        "starts_at": (datetime.now(timezone.utc) + timedelta(days=5)).isoformat(),
        "ticket_price": "25.50",
        "available_seats": 10,
    }
    return {**data, **changes}


def test_admin_creates_updates_adds_seats_and_deletes_event(admin_headers, user_headers):
    assert client.post("/api/events", json=event_payload()).status_code == 401
    assert client.post("/api/events", json=event_payload(), headers=user_headers).status_code == 403
    created = client.post("/api/events", json=event_payload(), headers=admin_headers)
    assert created.status_code == 201
    event_id = created.json()["id"]
    assert created.json()["code"] == "EVT-1"
    assert client.put(f"/api/events/{event_id}", json={"name": "Updated Jazz"}, headers=admin_headers).json()["name"] == "Updated Jazz"
    assert client.post(f"/api/events/{event_id}/add-seats", json={"quantity": 5}, headers=admin_headers).json()["available_seats"] == 15
    assert client.delete(f"/api/events/{event_id}", headers=admin_headers).status_code == 204
    assert client.get("/api/events", headers=user_headers).json() == []


def test_list_and_combined_search_filters(admin_headers, user_headers):
    assert client.post("/api/events", json=event_payload(), headers=admin_headers).status_code == 201
    assert client.post("/api/events", json=event_payload("EVT-2", name="Art Expo", venue="Gallery", category="Art", ticket_price="10.00"), headers=admin_headers).status_code == 201
    assert client.get("/api/events").status_code == 401
    assert client.get("/api/events/search").status_code == 401
    assert len(client.get("/api/events", headers=user_headers).json()) == 2
    future = (datetime.now(timezone.utc) + timedelta(days=1)).date().isoformat()
    last_day = (datetime.now(timezone.utc) + timedelta(days=10)).date().isoformat()
    found = client.get("/api/events/search", headers=user_headers, params={"name": "jazz", "venue": "city", "category": "music", "date_from": future, "date_to": last_day, "price_min": "20", "price_max": "30"})
    assert found.status_code == 200
    assert [item["code"] for item in found.json()] == ["EVT-1"]


def test_event_uniqueness_and_validation(admin_headers):
    assert client.post("/api/events", json=event_payload(), headers=admin_headers).status_code == 201
    assert client.post("/api/events", json=event_payload(), headers=admin_headers).status_code == 409
    second = client.post("/api/events", json=event_payload("EVT-2"), headers=admin_headers)
    assert second.status_code == 201
    assert client.put(f"/api/events/{second.json()['id']}", json={"code": "EVT-1"}, headers=admin_headers).status_code == 409
    assert client.post("/api/events", json=event_payload("BAD", ticket_price="-1"), headers=admin_headers).status_code == 422
    assert client.post("/api/events", json=event_payload("BAD", available_seats=-1), headers=admin_headers).status_code == 422
    assert client.post("/api/events", json=event_payload("BAD", starts_at="2020-01-01T00:00:00Z"), headers=admin_headers).status_code == 422
    assert client.post(f"/api/events/{second.json()['id']}/add-seats", json={"quantity": 0}, headers=admin_headers).status_code == 422


def test_user_cannot_update_delete_or_add_seats(admin_headers, user_headers):
    event_id = client.post("/api/events", json=event_payload(), headers=admin_headers).json()["id"]
    assert client.put(f"/api/events/{event_id}", json={"name": "Changed"}, headers=user_headers).status_code == 403
    assert client.delete(f"/api/events/{event_id}", headers=user_headers).status_code == 403
    assert client.post(f"/api/events/{event_id}/add-seats", json={"quantity": 1}, headers=user_headers).status_code == 403
    assert client.get("/api/events", headers=user_headers).json()[0]["name"] == "Jazz Night"


def test_seat_integer_overflow_is_rejected_without_changing_event(admin_headers):
    created = client.post("/api/events", json=event_payload(available_seats=2_147_483_647), headers=admin_headers)
    assert created.status_code == 201
    event_id = created.json()["id"]
    response = client.post(f"/api/events/{event_id}/add-seats", json={"quantity": 1}, headers=admin_headers)
    assert response.status_code == 422
    updated = client.put(f"/api/events/{event_id}", json={"available_seats": 2_147_483_648}, headers=admin_headers)
    assert updated.status_code == 422
    assert client.get("/api/events", headers=admin_headers).json()[0]["available_seats"] == 2_147_483_647
