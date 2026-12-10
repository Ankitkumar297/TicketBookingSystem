from sqlalchemy import select
import pytest

from app.create_admin import create_admin
from app.db import SessionLocal
from app.models import User
from app.security import verify_password


def test_admin_creation_requires_new_email_and_hashes_password(db_schema):
    with SessionLocal() as db:
        admin = create_admin("ADMIN@EXAMPLE.COM", "strong-admin-secret", db)
        assert admin.role == "admin"
        assert admin.email == "admin@example.com"
        assert verify_password("strong-admin-secret", admin.password_hash)
        assert admin.password_hash.startswith("$argon2id$")
        with pytest.raises(ValueError):
            create_admin("admin@example.com", "another-strong-secret", db)
        assert db.scalar(select(User).where(User.email == "admin@example.com")).role == "admin"
