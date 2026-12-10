import os
from urllib.parse import urlparse

import pytest

test_url = os.getenv("TEST_DATABASE_URL", "postgresql+psycopg://tickets:change-me-locally@localhost:55433/tickets_test")
if urlparse(test_url).path != "/tickets_test":
    raise RuntimeError("Tests require the isolated tickets_test PostgreSQL database")
os.environ["DATABASE_URL"] = test_url

from app.db import Base, engine  # noqa: E402


@pytest.fixture
def db_schema():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)
