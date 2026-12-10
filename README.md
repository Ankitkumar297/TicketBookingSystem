# Event Ticket Booking System

Phase 1 foundation for the Incubyte TDD Kata assessment. This repository contains a React frontend, a FastAPI backend, and PostgreSQL development infrastructure. The only API behavior implemented in this phase is `GET /health`.

## Technology stack

- Frontend: React, TypeScript, Vite, Tailwind CSS; Vitest and React Testing Library
- Backend: Python, FastAPI, SQLAlchemy, Alembic; Pytest
- Database and infrastructure: PostgreSQL, Docker Compose

## Local setup

Prerequisites: Python 3.11+, Node.js, npm, and Docker Desktop. Copy `.env.example` to `.env` and set a local password. The example values are for local development only.

```powershell
Copy-Item .env.example .env
docker compose up --build -d
```

The API is available at `http://localhost:8000/health`. PostgreSQL is exposed on port 5432. The frontend runs separately:

```powershell
cd frontend
npm install
npm run dev
npm test
npm run build
```

Run backend tests from `backend`:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python -m pip install -e '.[test]'
.\.venv\Scripts\python -m pytest
```

Run Alembic against the project's database from the API container:

```powershell
docker compose exec api alembic upgrade head
```

No domain tables or migrations are needed in Phase 1. `app/db.py` provides the SQLAlchemy base, engine, and session factory for later phases. If the default Docker subnet is occupied, set `COMPOSE_SUBNET` to an available `/24` range in `.env`.

## My AI Usage

OpenAI Codex assisted with repository setup, configuration, the health-check TDD cycle, verification, and this README. Every Codex-assisted commit includes the required trailer. The complete conversation export must be saved unchanged in `prompts/` by the assessment author if the chat tool does not provide an export API to Codex. No conversation transcript has been reconstructed or summarized as an export.
