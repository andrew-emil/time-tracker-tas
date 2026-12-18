# Time Tracker — Backend API

Node.js + Fastify + TypeScript REST API backed by Supabase (PostgreSQL, Auth, RLS, Storage, Realtime) with Zod validation on every route.

## Prerequisites

- **Node.js** `>= 20` (tested on Node v24)
- **Supabase Project** (PostgreSQL + Auth + Storage)

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create `.env` from `.env.example`:
   ```bash
   cp .env.example .env
   ```
   Fill in your Supabase credentials (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`).

3. Run database migrations (creates tables, indexes, triggers, RLS policies, Realtime publication, and `avatars` / `exports` Storage buckets):
   ```bash
   npm run db:migrate
   ```

4. Seed test data (1 admin, 5 employees, break rules, and 2 weeks of shifts & time entries including overtime, late arrivals, and currently clocked-in employees):
   ```bash
   npm run db:seed
   ```

5. Start the development server:
   ```bash
   npm run dev
   ```
   API runs at `http://localhost:4000` (health check at `GET /health`).

## Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Fastify dev server with watch mode (`tsx`) |
| `npm run typecheck` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run compiled production build (`node dist/server.js`) |
| `npm run db:migrate` | Apply `supabase/migrations/001_init.sql` |
| `npm run db:seed` | Seed users, break rules, shifts, and time entries |
| `npm test` | Run Vitest unit & route integration tests |

## Seeded Test Credentials

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@timeclock.dev` | `Admin123!` |
| **Employee** | `employee@timeclock.dev` | `Employee123!` |

## API Endpoints

All error responses follow `{ statusCode, error, message }`. Protected routes require `Authorization: Bearer <jwt>`.

### Auth & Reference
- `POST /auth/register` — Register new employee (`name`, `email`, `password`)
- `POST /auth/login` — Sign in (`email`, `password`) → returns JWT + user profile
- `POST /auth/forgot-password` — Trigger Supabase password reset email
- `GET /auth/me` — Current user profile including `role` (protected)
- `POST /auth/me/avatar` — Upload profile avatar to Supabase Storage `avatars` bucket (protected)
- `GET /break-rules` — List configured break rules (protected)
- `GET /employees` — List all employees (admin only)

### Shifts
- `GET /shifts/my` — Current employee's planned shifts (`from`, `to` filters)
- `GET /shifts` — All shifts (`userId`, `weekStart`, `from`, `to`, `includeCancelled`; admin only)
- `POST /shifts` — Create planned shift (admin only)
- `PATCH /shifts/:id` — Update or cancel planned shift (admin only)

### Time Entries & Breaks
- `POST /time-entries/clock-in` — Clock in using server UTC timestamp, auto-linked to today's shift
- `POST /time-entries/clock-out` — Clock out, auto-closes running break, evaluates break rules
- `POST /time-entries/:id/breaks` — Start break on open time entry
- `PATCH /breaks/:id/end` — End running break
- `GET /time-entries/my` — Current employee's paginated entries
- `GET /time-entries` — All entries (`userId`, `date`, `from`, `to`, `status`, `page`, `limit`; admin only)
- `PATCH /time-entries/:id` — Correct clock-in/out times with mandatory `correctionNote` (admin only)
- `PATCH /time-entries/:id/approve` — Approve closed time entry (admin only)

### Reports
- `GET /reports/summary` — KPIs + hours, overtime, late arrivals by `day` / `week` / `month` & employee (admin only)
- `GET /reports/export` — Download CSV report and persist copy to Supabase Storage `exports` bucket (admin only)
