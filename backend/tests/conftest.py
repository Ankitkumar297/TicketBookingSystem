import os
from urllib.parse import urlparse

import pytest

test_url = os.getenv("TEST_DATABASE_URL", "postgresql+psycopg://tickets:change-me-locally@localhost:55433/tickets_test")
if urlparse(test_url).path != "/tickets_test":
    raise RuntimeError("Tests require the isolated tickets_test PostgreSQL database")
os.environ["DATABASE_URL"] = test_url
os.environ["JWT_SECRET_KEY"] = "isolated-test-only-secret-at-least-32-chars"

from app.db import Base, engine  # noqa: E402
from app.db import SessionLocal  # noqa: E402
from app.models import User  # noqa: E402
from app.security import create_access_token, hash_password  # noqa: E402


@pytest.fixture
def db_schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def admin_headers(db_schema):
    with SessionLocal() as session:
        admin = User(email="admin@example.com", password_hash=hash_password("admin-secret-123"), role="admin")
        session.add(admin)
        session.commit()
        return {"Authorization": f"Bearer {create_access_token(str(admin.id))}"}


@pytest.fixture
def user_headers(db_schema):
    with SessionLocal() as session:
        user = User(email="user@example.com", password_hash=hash_password("user-secret-123"), role="user")
        session.add(user)
        session.commit()
        return {"Authorization": f"Bearer {create_access_token(str(user.id))}"}
