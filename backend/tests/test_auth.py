from fastapi.testclient import TestClient
import pytest
import jwt
from datetime import datetime, timedelta, timezone

from app.main import app
from app.security import jwt_secret


@pytest.fixture
def client(db_schema):
    return TestClient(app)


def test_register_and_login_issue_user_token(client):
    registered = client.post("/api/auth/register", json={"email": "Person@Example.com", "password": "long-secret-123"})
    assert registered.status_code == 201
    assert registered.json()["email"] == "person@example.com"
    assert registered.json()["role"] == "user"
    assert "password" not in registered.json()

    logged_in = client.post("/api/auth/login", json={"email": "PERSON@example.com", "password": "long-secret-123"})
    assert logged_in.status_code == 200
    assert logged_in.json()["access_token"]
    assert logged_in.json()["token_type"] == "bearer"
    assert logged_in.json()["user"]["email"] == "person@example.com"
    assert logged_in.json()["user"]["role"] == "user"


def test_registration_rejects_duplicate_email_and_admin_role(client):
    payload = {"email": "a@example.com", "password": "long-secret-123"}
    assert client.post("/api/auth/register", json=payload).status_code == 201
    assert client.post("/api/auth/register", json=payload).status_code == 409
    assert client.post("/api/auth/register", json={**payload, "email": "b@example.com", "role": "admin"}).status_code == 422


def test_invalid_registration_and_login(client):
    assert client.post("/api/auth/register", json={"email": "bad", "password": "short"}).status_code == 422
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "wrong"}).status_code == 401


def test_expired_and_tampered_tokens_are_rejected(client):
    client.post("/api/auth/register", json={"email": "token@example.com", "password": "long-secret-123"})
    token = client.post("/api/auth/login", json={"email": "token@example.com", "password": "long-secret-123"}).json()["access_token"]
    assert client.get("/api/bookings/me", headers={"Authorization": f"Bearer {token}x"}).status_code == 401
    expired = jwt.encode({"sub": "00000000-0000-0000-0000-000000000000", "iat": datetime.now(timezone.utc) - timedelta(hours=2), "exp": datetime.now(timezone.utc) - timedelta(hours=1)}, jwt_secret(), algorithm="HS256")
    assert client.get("/api/bookings/me", headers={"Authorization": f"Bearer {expired}"}).status_code == 401
