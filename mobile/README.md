# Chrono — Mobile Time Clock App

Expo SDK 58 + React Native + TypeScript + Expo Router mobile client for employees to clock in/out, track breaks, check break-rule compliance, view upcoming shifts, review daily/weekly history, and manage their profile.

## Setup

1. Install dependencies:
   ```bash
   bun install
   ```

2. Configure environment variables:
   ```bash
   cp .env.example .env
   ```
   Fill in `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.

   > **Networking Note**:
   > - iOS Simulator: `http://localhost:4000` works directly.
   > - Android Emulator: use `http://10.0.2.2:4000` (or leave `EXPO_PUBLIC_API_URL` unset on Android to default to `10.0.2.2:4000`).
   > - Physical Device (Expo Go / Dev Build): use your computer's LAN IP (e.g. `http://192.168.1.20:4000`).

3. Start Expo (ensure `/backend` is running on port `4000`):
   ```bash
   bun run start
   ```

## Scripts

| Command | Description |
| :--- | :--- |
| `bun run start` | Start Expo development server |
| `bun run ios` | Open on iOS Simulator |
| `bun run android` | Open on Android Emulator |
| `bun run web` | Start Expo web target |
| `bunx tsc --noEmit` | Run strict TypeScript typecheck |
| `bun run lint` | Run Expo ESLint check |

## Test Credentials (Seeded Employee)

- **Email**: `employee@timeclock.dev`
- **Password**: `Employee123!`

## Key Features

- **Secure Auth**: Login, Registration, Forgot Password (Supabase reset email), JWT persisted in `expo-secure-store` with automatic logout on expiry or `401`.
- **Time Clock & Breaks**: Tactile Reanimated Clock-In / Clock-Out hero button with haptic feedback, live elapsed timer, Start / End break timer, side-by-side Planned Shift vs. Actual Time, and real-time break rule compliance warnings.
- **Shifts & History**: Upcoming shifts list and Daily / Weekly grouped time history with overtime, break duration, correction notes, and status badges (`pending`, `approved`, `corrected`).
- **Bonus Features**: Local push reminders before shift start and when a break is due (`expo-notifications`), avatar upload to Supabase Storage (`expo-image-picker`), and Dark / Light / System theme switcher.
