# Chrono — Full-Stack Time Tracker

Mobile time clock, Fastify REST API, and Admin Web Dashboard — one connected TypeScript system backed by Supabase (PostgreSQL, Auth, RLS, Storage, and Realtime).

---

## Video Submissions

- **Google Drive Folder (All Videos)**: https://drive.google.com/drive/folders/1ACfnL1FQNwGcG85DOmp4IIWOEKOx_FB1
- **1. Full Application Walkthrough (MP4 — `recording.mp4`)**: https://drive.google.com/file/d/1ouOSHxstiJCQwZV5BDpzP7sRaWV7HULk/view
- **2. Mandatory Strength Showcase — Dashboard (MP4 — `strength showcase.mp4`)**: https://drive.google.com/file/d/17jLs637vXfaHtMk_4Y3vrR-ogttfB9Zo/view

*(Folder sharing is set to **Anyone with the link — Viewer**.)*

---

## Seeded Test Credentials

| Role | App | Email | Password |
| :--- | :--- | :--- | :--- |
| **Admin** | Web Dashboard | `admin@timeclock.dev` | `Admin123!` |
| **Employee** | Mobile App | `employee@timeclock.dev` | `Employee123!` |

The seed script populates **1 admin** and **5 employees** (Omar Hassan, Sara Ali, Karim Adel, Layla Fathy, Youssef Nabil) with **2 weeks of shifts and time entries**, including **overtime**, **late arrivals**, break-rule met/unmet cases, `pending` / `approved` / `corrected` statuses, and active live clock-ins.

---

## Repository Structure & Tech Stack

| Sub-project | Stack | Documentation | Env Template |
| :--- | :--- | :--- | :--- |
| `/backend` | Node.js · Fastify v5 · TypeScript · Zod · Vitest | [backend/README.md](./backend/README.md) | [backend/.env.example](./backend/.env.example) |
| `/dashboard` | React 19 · Vite · TypeScript · Tailwind CSS v4 · TanStack Router & Query · Framer Motion · Recharts | [dashboard/README.md](./dashboard/README.md) | [dashboard/.env.example](./dashboard/.env.example) |
| `/mobile` | Expo SDK 58 · React Native · TypeScript · Expo Router · SecureStore · Reanimated · Expo Notifications | [mobile/README.md](./mobile/README.md) | [mobile/.env.example](./mobile/.env.example) |
| **Database / Auth / Storage** | Supabase (PostgreSQL, Auth, RLS, Storage `avatars` & `exports`, Realtime) | [001_init.sql](./backend/supabase/migrations/001_init.sql) | — |

---

## Quick Start

### 1. Backend (`/backend`)
```bash
cd backend
bun install
cp .env.example .env
# Fill in SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, and DATABASE_URL
bun run db:migrate
bun run db:seed
bun run dev
```
Runs at `http://localhost:4000` (health check: `GET /health`).

### 2. Admin Web Dashboard (`/dashboard`)
```bash
cd dashboard
bun install
cp .env.example .env
# Fill in VITE_API_URL, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
bun run dev
```
Runs at `http://localhost:3000`.

### 3. Mobile App (`/mobile`)
```bash
cd mobile
bun install
cp .env.example .env
# Fill in EXPO_PUBLIC_API_URL, EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY
bun run start
```

---

## Architecture Highlights & Bonus Features

- **Dual-Layer Security & Data Integrity**:
  - Fastify `authenticate` & `requireAdmin` middleware verifies Supabase JWTs (`app_metadata.role`) and instantiates a **per-request user-scoped Supabase client**, so PostgreSQL **Row Level Security (RLS)** policies (`is_admin_or_manager()`) are enforced on every query.
  - Partial unique database indexes on `time_entries` (`WHERE clock_out IS NULL`) and `breaks` (`WHERE end_at IS NULL`) prevent double clock-ins and overlapping breaks.
  - Zod validation on all routes with consistent `{ statusCode, error, message }` error payloads.
- **Bonus Features Implemented**:
  1. **Live "Who Is Clocked In" Board** via Supabase Realtime on the dashboard with ticking timers and automatic TanStack Query cache invalidation.
  2. **Local Push Reminders** 15 minutes before shift start and when a break becomes due (`expo-notifications`).
  3. **Dark / Light Theme** across both the Admin Dashboard and Mobile App.
