# Time Tracker — Admin Web Dashboard

React (Vite) + TypeScript + Tailwind CSS v4 Admin Dashboard for managing employee attendance, time entry approvals & corrections, weekly shift scheduling, real-time clocked-in monitoring, and payroll CSV reporting.

## Tech Stack

- **React 19** + **Vite** + **TypeScript**
- **TanStack Router** (file-based type-safe routing + URL search params + auth guard)
- **TanStack Query** (caching, mutations, optimistic cache invalidation)
- **Tailwind CSS v4** + **Framer Motion** (responsive UI, dark/light theme, layout & modal transitions)
- **Supabase** (Auth for admin/manager accounts + Realtime live clocked-in board)
- **Recharts**, **Lucide React**, **Sonner**, **Zod**

## Setup

1. Install dependencies:
   ```bash
   bun install
   ```

2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Fill in:
   - `VITE_API_URL` (default `http://localhost:4000`)
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`

3. Start the development server (make sure `/backend` is also running):
   ```bash
   bun run dev
   ```
   Dashboard runs at `http://localhost:3000`.

## Scripts

| Command | Description |
| :--- | :--- |
| `bun run dev` | Start Vite dev server on port `3000` |
| `bun run generate-routes` | Regenerate `src/routeTree.gen.ts` from `src/routes/` |
| `bunx tsc --noEmit` | Run strict TypeScript typecheck |
| `bun run build` | Build production bundle into `dist/` |
| `bun run preview` | Preview production build locally |

## Features

- **Admin-Only Authentication**: Supabase Auth login restricted to `admin` / `manager` roles.
- **Operations Overview (`/`)**: KPI cards (clocked in now, hours this week, overtime, late arrivals today), **Live "Who Is Clocked In" Board** via Supabase Realtime, daily hours/overtime chart, and quick pending approvals.
- **Time Entries (`/time-entries`)**: Filter by employee, date, and status (`pending` / `approved` / `corrected`), inspect break-rule compliance, approve entries, and edit clock-in/out times with a mandatory correction note.
- **Shifts & Reports (`/shifts`)**: Interactive weekly shift planner grid (create, edit, cancel shifts) and day/week/month analytics with CSV export.
- **Dark / Light Theme**: Persisted theme toggle in the sidebar and login screen.
