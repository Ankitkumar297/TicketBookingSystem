from fastapi.testclient import TestClient
import pytest

from app.main import app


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


def test_registration_rejects_duplicate_email_and_admin_role(client):
    payload = {"email": "a@example.com", "password": "long-secret-123"}
    assert client.post("/api/auth/register", json=payload).status_code == 201
    assert client.post("/api/auth/register", json=payload).status_code == 409
    assert client.post("/api/auth/register", json={**payload, "email": "b@example.com", "role": "admin"}).status_code == 422


def test_invalid_registration_and_login(client):
    assert client.post("/api/auth/register", json={"email": "bad", "password": "short"}).status_code == 422
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "wrong"}).status_code == 401
