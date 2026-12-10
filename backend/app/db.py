import os

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Base(DeclarativeBase):
    pass


DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+psycopg://tickets:change-me-locally@localhost:55432/tickets")
engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)
