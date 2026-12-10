"""Create an admin from a terminal without exposing the password in shell history."""

import argparse
import getpass
import os

from pydantic import EmailStr, TypeAdapter
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import SessionLocal
from app.models import User
from app.security import hash_password


def create_admin(email: str, password: str, db: Session) -> User:
    normalized = TypeAdapter(EmailStr).validate_python(email).lower()
    if not 12 <= len(password) <= 128:
        raise ValueError("Password must be 12 to 128 characters")
    if db.scalar(select(User).where(User.email == normalized)) is not None:
        raise ValueError("Email already exists; existing users cannot be promoted by this command")
    admin = User(email=normalized, password_hash=hash_password(password), role="admin")
    db.add(admin)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ValueError("Email already exists") from None
    db.refresh(admin)
    return admin


def main() -> None:
    parser = argparse.ArgumentParser(description="Create a new administrator")
    parser.add_argument("--email", required=True)
    args = parser.parse_args()
    if not os.getenv("DATABASE_URL"):
        parser.error("DATABASE_URL must be explicitly configured")
    password = getpass.getpass("Admin password: ")
    if password != getpass.getpass("Confirm password: "):
        parser.error("Passwords do not match")
    with SessionLocal() as db:
        try:
            admin = create_admin(args.email, password, db)
        except ValueError as exc:
            parser.error(str(exc))
    print(f"Created admin {admin.email}")


if __name__ == "__main__":
    main()
