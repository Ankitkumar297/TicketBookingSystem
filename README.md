# Event Ticket Booking System

Incubyte TDD Kata implementation. Phase 2 provides the complete backend API; the React frontend remains a setup scaffold.

## Stack

- Backend: Python, FastAPI, SQLAlchemy, Alembic, PostgreSQL, Pytest
- Authentication: Argon2id password hashes and 30-minute HS256 JWTs
- Frontend scaffold: React, TypeScript, Vite, Tailwind CSS, Vitest, React Testing Library
- Infrastructure: Docker Compose

## Local setup

Requires Docker Desktop. Copy `.env.example` to `.env`, set a unique PostgreSQL password, and generate a random JWT secret of at least 32 characters. Keep `.env` local. The `COMPOSE_SUBNET` is configurable if it conflicts with another network. PostgreSQL is exposed on host port `55432` by default, avoiding the host's existing port 5432 listener.

```powershell
Copy-Item .env.example .env
# Edit .env: set POSTGRES_PASSWORD, DATABASE_URL, TEST_DATABASE_URL and JWT_SECRET_KEY.
docker compose up -d --build
docker compose exec api alembic upgrade head
Invoke-RestMethod http://localhost:8000/health
```

The `DATABASE_URL` inside the API container is built from the Compose database variables. For a fresh local database, choose the password before the first `docker compose up`; changing it later does not change a persisted PostgreSQL volume's password.

Create an administrator interactively. The command refuses to promote an existing account and never accepts a password on the command line:

```powershell
docker compose exec api python -m app.create_admin --email admin@example.com
```

## API

| Method | Path | Access | Purpose |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Register a user |
| POST | `/api/auth/login` | Public | Obtain bearer token |
| POST | `/api/events` | Admin | Create event |
| GET | `/api/events` | Public | List upcoming events |
| GET | `/api/events/search` | Public | Search upcoming events |
| PUT | `/api/events/{id}` | Admin | Update event |
| DELETE | `/api/events/{id}` | Admin | Soft delete event |
| POST | `/api/events/{id}/add-seats` | Admin | Add available seats |
| POST | `/api/events/{id}/book` | Authenticated | Book tickets |
| GET | `/api/bookings/me` | Authenticated | List own bookings |
| POST | `/api/bookings/{id}/cancel` | Booking owner | Cancel before start |

Create an event with `code`, `name`, `venue`, `category`, a timezone-aware ISO 8601 `starts_at`, decimal `ticket_price`, and integer `available_seats`. Search accepts optional `name`, `venue`, `category`, `date_from`, `date_to`, `price_min`, and `price_max` parameters together. Booking takes a strict positive integer `quantity`.

**Deletion policy:** Event deletion is a soft delete. Deleted events disappear from listing and search and cannot be booked or changed. Their rows and historical bookings remain. Owners may cancel existing bookings before the event starts; restored seats remain on the hidden event. Foreign keys restrict physical deletion of referenced rows.

Booking and cancellation lock PostgreSQL rows in transactions. A booking stores its total price at purchase time; later event price changes do not rewrite it. Cancellation locks the booking row before restoring seats so competing requests cannot restore the same seats twice.

## Tests and migrations

The test suite uses a separate PostgreSQL container with a temporary data directory and host port `55433`. Set `TEST_DATABASE_URL` to that database and never to a development or production database. The test fixture refuses any URL whose database name is not `tickets_test` and recreates its tables per test.

```powershell
docker compose --profile test up -d test_db
cd backend
py -3 -m venv .venv
.\.venv\Scripts\python -m pip install -e '.[test]'
$env:TEST_DATABASE_URL = 'postgresql+psycopg://tickets:YOUR_TEST_PASSWORD@localhost:55433/tickets_test'
.\.venv\Scripts\python -m pytest -q --cov=app --cov-report=term-missing
```

Run migration drift checks against an empty test database, outside a running test suite:

```powershell
$env:DATABASE_URL = $env:TEST_DATABASE_URL
.\.venv\Scripts\python -m alembic upgrade head
.\.venv\Scripts\python -m alembic check
```

The frontend scaffold can be checked with `cd frontend`, `npm install`, `npm test`, `npm run build`, and `npm audit`.

## My AI Usage

OpenAI Codex assisted with Phase 1 setup and Phase 2 backend implementation, tests, migrations, security dependency review, and documentation. Health, authentication, event, booking, and admin-command work was recorded in separate red and green commits. Codex-assisted commits carry the required trailer. The complete chat export must be saved unchanged in `prompts/` by the assessment author; no transcript has been reconstructed or summarized as an export.
