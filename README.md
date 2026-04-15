# CityPulse MVP

Simple MVP prototype of the CityPulse urban operations platform based on the architecture described in `CityPulse_MVP_Architecture.md`.

## What is included

- `frontend/` - React dashboard for operators and analysts.
- `backend/` - Express API with JWT auth and modular routes.
- `backend/db/schema.sql` - PostgreSQL schema.
- `backend/db/seed.sql` - seed data for demo users, dictionaries, events and incidents.
- `docker-compose.yml` - optional PostgreSQL startup for local development.

## MVP features

- login with roles: `operator`, `analyst`, `admin`;
- event monitoring with filters by district and type;
- incident queue with status update and comments;
- summary KPIs and grouped incident reports;
- ingestion endpoint for external city systems;
- basic PostgreSQL-backed data model.

## Project structure

```text
.
├── backend
│   ├── db
│   └── src
├── frontend
├── CityPulse_MVP_Architecture.md
├── docker-compose.yml
└── README.md
```

## Demo accounts

- `operator@citypulse.local / operator123`
- `analyst@citypulse.local / analyst123`
- `admin@citypulse.local / admin123`

## Option 1: Start PostgreSQL with Docker

1. Start the database:

```bash
docker compose up -d
```

2. PostgreSQL will be available with:
   - database: `citypulse`
   - user: `postgres`
   - password: `postgres`
   - port: `5432`

## Option 2: Use local PostgreSQL

1. Create database:

```bash
createdb citypulse
```

2. Apply schema and seed:

```bash
psql -d citypulse -f backend/db/init.sql
```

## Backend setup

1. Go to backend:

```bash
cd backend
```

2. Create `.env` if you want custom settings, or use defaults from the root `.env.example`.

Example:

```env
PORT=4000
JWT_SECRET=citypulse-dev-secret
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=postgres
DB_NAME=citypulse
```

3. Install packages and start:

```bash
npm install
npm run dev
```

Backend will run on `http://localhost:4000`.

Health check:

```bash
curl http://localhost:4000/health
```

## Frontend setup

1. Go to frontend:

```bash
cd frontend
```

2. Create `.env` only if backend URL differs from default:

```env
VITE_API_URL=http://localhost:4000/api/v1
```

3. Install packages and start:

```bash
npm install
npm run dev
```

Frontend will run on `http://localhost:5173`.

## Main API endpoints

- `POST /api/v1/auth/login`
- `GET /api/v1/events`
- `GET /api/v1/incidents`
- `PATCH /api/v1/incidents/:id`
- `POST /api/v1/incidents/:id/comments`
- `GET /api/v1/reports/summary`
- `GET /api/v1/reports/incidents`
- `GET /api/v1/reports/incidents/export`
- `POST /api/v1/events/ingest`
- `POST /api/v1/admin/source-systems`

## Example ingestion request

Use one of the seeded source API keys:

- `traffic-feed` -> `traffic-secret-key`
- `utility-feed` -> `utility-secret-key`
- `security-feed` -> `security-secret-key`

Example:

```bash
curl -X POST http://localhost:4000/api/v1/events/ingest \
  -H "Content-Type: application/json" \
  -H "x-source-api-key: traffic-secret-key" \
  -d '{
    "sourceSystemCode": "traffic-feed",
    "externalEventId": "traffic-1100",
    "eventTypeCode": "traffic",
    "severity": "high",
    "title": "Traffic congestion at Ring Road",
    "description": "Average speed dropped below 15 km/h.",
    "districtCode": "center",
    "latitude": 55.7522,
    "longitude": 37.6156
  }'
```

## Manual verification scenario

1. Start PostgreSQL, backend and frontend.
2. Login as `operator@citypulse.local`.
3. Open `Dashboard` and confirm KPI cards and recent activity are visible.
4. Open `Events` and filter by district or event type.
5. Open `Incidents`, change an incident status, assign a service unit and add a comment.
6. Open `Reports` and export grouped statistics to CSV.

## Notes

- The current MVP uses a modular monolith.
- Realtime updates are simplified through periodic polling from the frontend.
- The map is intentionally not implemented to keep the prototype lightweight.
