# Event Ticket Booking System

Incubyte TDD Kata implementation. Gatherline is an event ticketing application with a FastAPI API, PostgreSQL transactions, and a responsive React frontend. The latest UI pass makes discovery, booking, and administration more compact while preserving the existing API and database. No cloud deployment has been made.

**Important: Andrey Sitnik (@ai) appears as a contributor solely due to incorrect Git email attribution in 18 AI-assisted commits. He did not contribute to this project or its development.**

## Features and architecture

Users can register, sign in, search upcoming events with combined filters, book tickets, review their booking history, and cancel before an event starts. Administrators can create and edit events, add seats, and hide events. The API is the authority for every permission and business rule; frontend route checks are for navigation and feedback.

`frontend/src/pages` contains page workflows, `frontend/src/components` contains shared UI, `frontend/src/api` contains typed HTTP calls, and `frontend/src/auth` owns the in-memory session. `backend/app/auth.py`, `events.py`, and `bookings.py` define HTTP contracts; `services/booking_service.py` owns transactional booking changes. SQLAlchemy models and Alembic migrations define the database schema. Docker Compose runs development, isolated integration-test, and isolated browser-test PostgreSQL services.

The three database tables are `users`, `events`, and `bookings`. UUID primary keys identify all records. Users have unique lowercase emails, Argon2id password hashes, and a constrained user/admin role. Events have a unique code, UTC-aware start timestamp, `Numeric(12,2)` price, nonnegative available seats, and optional `deleted_at`. Bookings reference a user and event, store quantity, immutable price snapshot, timestamp, and constrained confirmed/cancelled status. Foreign keys restrict physical deletion of referenced users and events. Migrations `0001_users`, `0002_events`, and `0003_bookings` are the current schema history.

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
Admin seat changes also account for confirmed bookings so a later cancellation can always restore its seats within PostgreSQL's integer range. Ticket totals exceeding the `Numeric(12,2)` limit are rejected before a write.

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

The browser test uses the separate temporary `tickets_e2e` PostgreSQL service and API on port 8001. It starts its own Vite server on port 5174, registers a synthetic user, exercises both roles and all main workflows, and captures sanitized screenshots. Set `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_USER_EMAIL`, and `E2E_USER_PASSWORD` to test-only values in your shell. The admin email must be unique within this temporary database. Then:

```powershell
docker compose --profile e2e up -d --build e2e_api
docker compose exec e2e_api alembic upgrade head
docker compose exec e2e_api python -m app.create_admin --email YOUR_TEST_ADMIN_EMAIL
cd frontend
npm ci
npm run test:e2e
```

The admin command asks for the password interactively. The browser test never writes to the normal `tickets` database. Remove the temporary containers after testing with `docker compose stop e2e_api e2e_db` and `docker compose rm -f e2e_api e2e_db`.
By default, browser screenshots go to ignored `artifacts/e2e/`. Set `E2E_CAPTURE_DOCS=1` only when deliberately updating the tracked `docs/screenshots/` images, then review the images before committing them.

## Verified results

The [tracked test report](docs/test-report.md) records the latest run: **21 backend tests passed at 92% coverage**, **32 frontend tests passed at 86.01% statement coverage**, and **one real Chromium E2E workflow passed** against isolated PostgreSQL. TypeScript and production build passed. `npm audit` found zero vulnerabilities; `pip-audit` found no known dependency vulnerabilities (the unpublished local package was skipped).

A fresh local clone was configured from `.env.example` with newly generated secrets and separate ports. Docker built and started its API and database, Alembic reached `0003_bookings (head)`, health returned `ok`, registration and login succeeded, an authenticated event list returned 200, and `npm ci && npm run build` succeeded. This was a local smoke test, not a cloud deployment.

## Screenshots

All images below were captured from the running application with synthetic data; account emails were hidden during capture.

| Workflow | Screenshot |
| --- | --- |
| Login | ![Login page](docs/screenshots/login-desktop.png) |
| Registration | ![Registration page](docs/screenshots/registration-desktop.png) |
| Event discovery | ![Event discovery](docs/screenshots/events-desktop.png) |
| Ticket booking | ![Ticket quantity and total](docs/screenshots/ticket-booking-desktop.png) |
| Booking review | ![Booking confirmation dialog](docs/screenshots/booking-review-desktop.png) |
| Booking history | ![Confirmed booking history](docs/screenshots/booking-history-desktop.png) |
| Admin dashboard | ![Admin event dashboard](docs/screenshots/admin-desktop.png) |

Responsive captures: [mobile login](docs/screenshots/login-mobile.png), [mobile discovery](docs/screenshots/events-mobile.png), and [tablet discovery](docs/screenshots/events-tablet.png). The browser test checks 390 px and 820 px widths for horizontal overflow.

## Deployment preparation

`render.yaml` describes a Render Docker web service with `/health`, a generated JWT secret, and a manually supplied `DATABASE_URL`. `frontend/vercel.json` builds the Vite app and rewrites `/api/*` to the Render API, keeping browser requests same-origin. **Replace the placeholder Render hostname before any deployment.** In Vercel, set the project root to `frontend`.

For Neon, create a PostgreSQL database and copy its connection string into Render's `DATABASE_URL` secret. Use SQLAlchemy's `postgresql+psycopg://` scheme and require TLS (`sslmode=require`). Run `alembic upgrade head` against the direct Neon connection before starting the service; keep the URL out of Git and shell history. Create the first administrator interactively with `python -m app.create_admin --email ...` in the configured backend environment. Review all settings and costs before approving a deployment. These files have not been deployed or verified against a live Neon, Render, or Vercel account. See [Render's Blueprint reference](https://render.com/docs/blueprint-spec), [Vercel's external rewrite documentation](https://vercel.com/docs/routing/rewrites), and [Neon's connection guidance](https://neon.com/faqs).

## My AI Usage

OpenAI Codex assisted with Phase 1 repository setup and health-check TDD; Phase 2 API, models, migrations, PostgreSQL concurrency tests, admin command, and dependency review; Phase 3 protected event reads, React UI, unit and browser tests; and Phase 4 audit, overflow tests and fixes, test isolation, coverage expansion, screenshots, dependency audits, documentation, and deployment preparation. Codex then inspected the running UI in Chromium, revised the frontend layout, added a booking review dialog and focus restoration with RED/GREEN tests, corrected the admin count, and recaptured the screenshots. I used Codex to propose code and tests, run commands, inspect failures, and revise implementation. The human assessment author must review the changes and decide whether to deploy or submit. Test results in this README come from local commands and are detailed in the tracked report.

**AI conversation history.** `prompts/` contains the original local Codex JSONL session covering the Phase 1–4 and UI conversations. Only credential values and generated JWTs were redacted before tracking; see `prompts/README.md` for provenance and hashes. The session was still active when saved for submission, so the saved file is a point-in-time copy of all conversation records available at that moment.
