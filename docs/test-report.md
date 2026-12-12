# Phase 4 verification report

Run on 12 December 2026 (Asia/Kolkata) against the local checkout. Results below are actual command output, not projected results.

| Check | Command or environment | Result |
| --- | --- | --- |
| Backend API and PostgreSQL integration | `.\.venv\Scripts\python -m pytest -q --cov=app --cov-report=term-missing` | **21 passed**, **92%** statement coverage (403 statements, 33 missed) |
| Frontend unit and component tests | `npm run test:coverage` | **32 passed** in 6 files; **86.01%** statements (326/379), 83.58% branches, 77.34% functions, 96.31% lines |
| Browser E2E | `npm run test:e2e` with isolated `tickets_e2e` PostgreSQL and API on port 8001 | **1 passed** (25.5 s, screenshot capture run); admin create/edit/add seats/delete, user registration/login/search/booking review/cancellation, role guard, desktop/tablet/mobile overflow checks |
| TypeScript and production bundle | `npm run build` (`tsc -b && vite build`) | Passed; 2,332 modules transformed |
| Frontend dependency audit | `npm audit --audit-level=low` | **0 vulnerabilities** |
| Backend dependency audit | `.\.venv\Scripts\python -m pip_audit --local --progress-spinner off` | **No known vulnerabilities**; local `event-ticket-api` skipped because it is not published on PyPI |
| Fresh clone smoke test | New local clone, fresh generated `.env`, `docker compose up -d --build db api`, `alembic upgrade head`, HTTP requests, `npm ci`, `npm run build` | Passed: migration at `0003_bookings (head)`; `/health` returned `ok`; registration 201, login 200, authenticated event list 200; frontend production build passed |
| Migration drift | From `backend`: `alembic upgrade head` then `alembic check` against `tickets_test` | Passed: `No new upgrade operations detected.` |

The backend suite runs against `tickets_test`, an isolated PostgreSQL database. It tests all eleven required API routes, role authorization, expired/tampered JWTs, input validation, unique and check constraints, price snapshots, booking and cancellation locks, failed insertion rollback, and two concurrent requests for the last seat or the same cancellation. The concurrency assertions observed `[201, 409]` for bookings and `[200, 409]` for cancellations; both tests passed. New range tests first failed with real PostgreSQL numeric/integer overflow, then passed after application validation; seat counts remained unchanged on rejection. A further red test found that an admin could leave no integer capacity to restore a confirmed booking; the green fix rejects that seat change while holding the event row lock.

The browser test uses `tickets_e2e` in a temporary PostgreSQL container. It cannot reach the normal `tickets` database through its API configuration. Its synthetic account and event are isolated and the database is discarded when the test containers are removed. The previous Phase 3 development data was cleaned with a transaction after verifying ownership: four soft-deleted `E2E-*` events, three related bookings, and three generated test users were removed. The reusable Phase 3 admin and base user were retained. No unrelated records were removed.

Screenshots in `docs/screenshots/` come from the passing browser run. The account email is hidden during capture; credentials were never entered before login and registration screenshots. Event codes, names and emails used by the test are synthetic. The UI pass shortened the hero and filter area, gave sparse event sets a wider card layout, added category-colored visual treatments, and introduced a keyboard-accessible booking review dialog. The test first failed when focus was lost after dismissing that dialog; the shared dialog hook now restores focus to its trigger. A separate red/green cycle corrected the admin's singular event count. The backend code, API contracts, and development database were not changed during this UI pass.

## Limits

- Browser coverage is one comprehensive Chromium workflow, not a cross-browser matrix. Tablet and mobile layouts were checked at 820×1180 and 390×844; both had no horizontal document overflow.
- The Vercel, Render and Neon configuration was prepared and locally checked, but no public deployment or live cloud database was created.
- The complete original Incubyte assessment document is not present in this repository. Compliance was checked against the Phase 1–4 requirements supplied in this conversation.
- `prompts/` contains the original local Codex JSONL session for the assessment, with credential and JWT values redacted. The source session was active when copied; the tracked file is complete through its recorded snapshot time. See `prompts/README.md`.
