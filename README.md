# Event Ticket Booking System

Incubyte TDD Kata implementation. Phase 3 adds the Gatherline frontend, real API integration, and protected event discovery.

## Stack

- Backend: Python, FastAPI, SQLAlchemy, Alembic, PostgreSQL, Pytest
- Authentication: Argon2id password hashes and 30-minute HS256 JWTs
- Frontend: React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Axios, Vitest, React Testing Library, Playwright
- Infrastructure: Docker Compose

## Local setup

Requires Docker Desktop. Copy `.env.example` to `.env`, set a unique PostgreSQL password, and generate a random JWT secret of at least 32 characters. Keep `.env` local. The `COMPOSE_SUBNET` is configurable if it conflicts with another network. PostgreSQL is exposed on host port `55432` by default, avoiding the host's existing port 5432 listener.

```powershell
Copy-Item .env.example .env
# Edit .env: set POSTGRES_PASSWORD, DATABASE_URL, TEST_DATABASE_URL and JWT_SECRET_KEY.
docker compose up -d --build
docker compose exec api alembic upgrade head
Invoke-RestMethod http://localhost:8000/health
cd frontend
npm install
npm run dev
```

Open the frontend at `http://localhost:5173`. Vite proxies `/api` to `http://localhost:8000`. Tokens are kept in memory and cleared on logout, expiry, or an authenticated 401 response; a page reload requires a new sign-in. The production build needs a reverse proxy for `/api` when deployed later.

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
| GET | `/api/events` | Authenticated | List upcoming events |
| GET | `/api/events/search` | Authenticated | Search upcoming events |
| PUT | `/api/events/{id}` | Admin | Update event |
| DELETE | `/api/events/{id}` | Admin | Soft delete event |
| POST | `/api/events/{id}/add-seats` | Admin | Add available seats |
| POST | `/api/events/{id}/book` | Authenticated | Book tickets |
| GET | `/api/bookings/me` | Authenticated | List own bookings |
| POST | `/api/bookings/{id}/cancel` | Booking owner | Cancel before start |

Create an event with `code`, `name`, `venue`, `category`, a timezone-aware ISO 8601 `starts_at`, decimal `ticket_price`, and integer `available_seats`. Search accepts optional `name`, `venue`, `category`, `date_from`, `date_to`, `price_min`, and `price_max` parameters together. Booking takes a strict positive integer `quantity`.

**Deletion policy:** Event deletion is a soft delete. Deleted events disappear from listing and search and cannot be booked or changed. Their rows and historical bookings remain. Owners may cancel existing bookings before the event starts; restored seats remain on the hidden event. Foreign keys restrict physical deletion of referenced rows.

Booking and cancellation lock PostgreSQL rows in transactions. A booking stores its total price at purchase time; later event price changes do not rewrite it. Cancellation locks the booking row before restoring seats so competing requests cannot restore the same seats twice.

The frontend includes registration and login, protected user and admin routes, event discovery with combined filters, ticket booking, booking history and cancellation, and admin event management. Booking history includes retained event details after an event is hidden. The UI displays monetary amounts without a currency symbol because the backend model does not specify a currency.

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

Run frontend checks from `frontend` with `npm test`, `npm run test:coverage`, `npx tsc --noEmit`, `npm run build`, and `npm audit`.

The real browser test requires the running API and Vite server, a locally created admin, and an unused user email. It registers the user, exercises both roles against PostgreSQL, and captures desktop and mobile screenshots under the ignored `artifacts/` directory. Set `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_USER_EMAIL`, and `E2E_USER_PASSWORD` in your shell, then run `npm run test:e2e` from `frontend`. Use test-only credentials; the test creates and soft-deletes an event and leaves local test accounts and booking history in the development database.

## My AI Usage

OpenAI Codex assisted with Phase 1 setup, Phase 2 backend implementation, and Phase 3 access-control corrections, frontend code, tests, browser verification, and documentation. Feature work was recorded in separate red and green commits. Codex-assisted commits carry the trailer required for their phase. The complete chat export must be saved unchanged in `prompts/` by the assessment author; no transcript has been reconstructed or summarized as an export.
