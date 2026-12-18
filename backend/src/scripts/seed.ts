import { loadEnv } from '../config/env.js';
import { getSupabaseAdmin } from '../lib/supabase.js';
import {
  calculateLateMinutes,
  calculateTakenBreakMinutes,
  evaluateBreakRules,
  minutesBetween,
} from '../lib/time-calc.js';
import type { BreakRule, UserRole } from '../types/database.js';

interface SeedUserSpec {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  weeklyTargetHours: number;
}

const SEED_USERS: SeedUserSpec[] = [
  {
    email: 'admin@timeclock.dev',
    password: 'Admin123!',
    name: 'Nadia Mansour',
    role: 'admin',
    weeklyTargetHours: 40,
  },
  {
    email: 'employee@timeclock.dev',
    password: 'Employee123!',
    name: 'Omar Hassan',
    role: 'employee',
    weeklyTargetHours: 40,
  },
  {
    email: 'sara.ali@timeclock.dev',
    password: 'Employee123!',
    name: 'Sara Ali',
    role: 'employee',
    weeklyTargetHours: 40,
  },
  {
    email: 'karim.adel@timeclock.dev',
    password: 'Employee123!',
    name: 'Karim Adel',
    role: 'employee',
    weeklyTargetHours: 40,
  },
  {
    email: 'layla.fathy@timeclock.dev',
    password: 'Employee123!',
    name: 'Layla Fathy',
    role: 'employee',
    weeklyTargetHours: 36,
  },
  {
    email: 'youssef.nabil@timeclock.dev',
    password: 'Employee123!',
    name: 'Youssef Nabil',
    role: 'employee',
    weeklyTargetHours: 40,
  },
];

const LOCATIONS = ['Cairo HQ', 'Maadi Branch', 'New Cairo Hub', 'Remote'] as const;

function utcDateAt(baseUtcMidnight: Date, dayOffset: number, hour: number, minute: number): Date {
  return new Date(
    Date.UTC(
      baseUtcMidnight.getUTCFullYear(),
      baseUtcMidnight.getUTCMonth(),
      baseUtcMidnight.getUTCDate() + dayOffset,
      hour,
      minute,
      0,
      0
    )
  );
}

async function ensureUser(spec: SeedUserSpec): Promise<string> {
  const admin = getSupabaseAdmin();

  const { data: listData, error: listErr } = await admin.auth.admin.listUsers({
    page: 1,
    perPage: 200,
  });
  if (listErr) {
    throw new Error(`Failed to list auth users: ${listErr.message}`);
  }

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === spec.email.toLowerCase()
  );

  let userId: string;
  if (existing) {
    userId = existing.id;
    await admin.auth.admin.updateUserById(userId, {
      password: spec.password,
      user_metadata: { name: spec.name },
      app_metadata: { role: spec.role },
    });
  } else {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: spec.email,
      password: spec.password,
      email_confirm: true,
      user_metadata: { name: spec.name },
      app_metadata: { role: spec.role },
    });
    if (createErr || !created.user) {
      throw new Error(`Failed to create user ${spec.email}: ${createErr?.message}`);
    }
    userId = created.user.id;
  }

  const { error: profileErr } = await admin.from('profiles').upsert(
    {
      id: userId,
      name: spec.name,
      email: spec.email,
      role: spec.role,
      weekly_target_hours: spec.weeklyTargetHours,
    },
    { onConflict: 'id' }
  );

  if (profileErr) {
    throw new Error(`Failed to upsert profile for ${spec.email}: ${profileErr.message}`);
  }

  return userId;
}

async function seed(): Promise<void> {
  const env = loadEnv();
  if (env.SUPABASE_SERVICE_ROLE_KEY.includes('your-service-role-key')) {
    throw new Error(
      'Please replace SUPABASE_SERVICE_ROLE_KEY in backend/.env with your real Supabase service role key before running db:seed.'
    );
  }

  const admin = getSupabaseAdmin();

  console.log('1/4 Seeding auth users & profiles...');
  const userIds = new Map<string, string>();
  for (const spec of SEED_USERS) {
    const id = await ensureUser(spec);
    userIds.set(spec.email, id);
  }

  const adminId = userIds.get('admin@timeclock.dev')!;
  const employees = SEED_USERS.filter((u) => u.role === 'employee').map((u) => ({
    ...u,
    id: userIds.get(u.email)!,
  }));

  console.log('2/4 Upserting break rules...');
  const { error: ruleErr } = await admin.from('break_rules').upsert(
    [
      { min_work_minutes: 360, required_break_minutes: 30 },
      { min_work_minutes: 540, required_break_minutes: 45 },
    ],
    { onConflict: 'min_work_minutes' }
  );
  if (ruleErr) {
    throw new Error(`Failed to upsert break rules: ${ruleErr.message}`);
  }

  const { data: rulesData } = await admin
    .from('break_rules')
    .select('*')
    .order('min_work_minutes', { ascending: true });
  const rules = (rulesData ?? []) as BreakRule[];

  console.log('3/4 Resetting seeded shifts & time entries for clean idempotency...');
  const employeeIds = employees.map((e) => e.id);
  await admin.from('time_entries').delete().in('user_id', employeeIds);
  await admin.from('shifts').delete().in('user_id', employeeIds);

  console.log('4/4 Creating 2 weeks of shifts, time entries, breaks, overtime & late arrivals...');
  const now = new Date();
  const todayMidnight = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );

  // Collect 10 past workdays (excluding weekends) + today + 4 upcoming workdays
  const pastWorkdays: number[] = [];
  let cursor = -1;
  while (pastWorkdays.length < 10) {
    const d = utcDateAt(todayMidnight, cursor, 0, 0);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      pastWorkdays.unshift(cursor);
    }
    cursor -= 1;
  }

  const upcomingWorkdays: number[] = [];
  let fwd = 1;
  while (upcomingWorkdays.length < 4) {
    const d = utcDateAt(todayMidnight, fwd, 0, 0);
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      upcomingWorkdays.push(fwd);
    }
    fwd += 1;
  }

  for (let empIdx = 0; empIdx < employees.length; empIdx++) {
    const emp = employees[empIdx]!;

    // Past 10 workdays: shift + completed time entry + breaks
    for (let dayIdx = 0; dayIdx < pastWorkdays.length; dayIdx++) {
      const dayOffset = pastWorkdays[dayIdx]!;
      const shiftStartHour = 9;
      const shiftEndHour = 17;
      const plannedStart = utcDateAt(todayMidnight, dayOffset, shiftStartHour, 0);
      const plannedEnd = utcDateAt(todayMidnight, dayOffset, shiftEndHour, 0);
      const location = LOCATIONS[(empIdx + dayIdx) % LOCATIONS.length]!;

      const { data: shiftRow, error: shiftErr } = await admin
        .from('shifts')
        .insert({
          user_id: emp.id,
          planned_start: plannedStart.toISOString(),
          planned_end: plannedEnd.toISOString(),
          location,
          status: 'scheduled',
        })
        .select('id')
        .single<{ id: string }>();

      if (shiftErr || !shiftRow) {
        throw new Error(`Failed to insert shift: ${shiftErr?.message}`);
      }

      // Deterministic variation: late arrivals, overtime, missed break rule, corrected, approved, pending
      const isLate = (empIdx + dayIdx) % 4 === 1;
      const lateMin = isLate ? 15 + ((empIdx * 5 + dayIdx * 3) % 20) : 0;
      const isOvertime = (empIdx + dayIdx) % 3 === 0;
      const extraWorkMin = isOvertime ? 75 + ((empIdx + dayIdx) % 3) * 20 : 0;
      const missedBreakRule = empIdx === 2 && dayIdx === 4;

      const clockIn = new Date(plannedStart.getTime() + lateMin * 60_000);
      const clockOut = new Date(plannedEnd.getTime() + extraWorkMin * 60_000);

      const breakStart = new Date(clockIn.getTime() + 3.5 * 3600_000);
      const breakDurationMin = missedBreakRule ? 15 : isOvertime ? 45 : 30;
      const breakEnd = new Date(breakStart.getTime() + breakDurationMin * 60_000);

      const grossMin = minutesBetween(clockIn.toISOString(), clockOut.toISOString());
      const takenBreakMin = calculateTakenBreakMinutes([
        { start_at: breakStart.toISOString(), end_at: breakEnd.toISOString() },
      ]);
      const breakEval = evaluateBreakRules(grossMin, takenBreakMin, rules);
      const netWorkMin = Math.max(0, grossMin - takenBreakMin);
      const computedLate = calculateLateMinutes(clockIn.toISOString(), plannedStart.toISOString());

      let status: 'pending' | 'approved' | 'corrected' = 'approved';
      let correctedBy: string | null = null;
      let correctionNote: string | null = null;

      if (dayIdx >= 8) {
        status = 'pending';
      } else if ((empIdx + dayIdx) % 7 === 2) {
        status = 'corrected';
        correctedBy = adminId;
        correctionNote = 'Adjusted punch time after badge reader sync delay.';
      }

      const { data: entryRow, error: entryErr } = await admin
        .from('time_entries')
        .insert({
          user_id: emp.id,
          shift_id: shiftRow.id,
          clock_in: clockIn.toISOString(),
          clock_out: clockOut.toISOString(),
          status,
          corrected_by: correctedBy,
          correction_note: correctionNote,
          taken_break_minutes: takenBreakMin,
          required_break_minutes: breakEval.requiredBreakMinutes,
          break_rule_met: breakEval.breakRuleMet,
          net_work_minutes: netWorkMin,
          late_minutes: computedLate,
        })
        .select('id')
        .single<{ id: string }>();

      if (entryErr || !entryRow) {
        throw new Error(`Failed to insert time entry: ${entryErr?.message}`);
      }

      const { error: breakErr } = await admin.from('breaks').insert({
        time_entry_id: entryRow.id,
        start_at: breakStart.toISOString(),
        end_at: breakEnd.toISOString(),
      });
      if (breakErr) {
        throw new Error(`Failed to insert break: ${breakErr.message}`);
      }
    }

    // Today's shift for all 5 employees
    const todayPlannedStart = new Date(now.getTime() - 3 * 3600_000);
    const todayPlannedEnd = new Date(todayPlannedStart.getTime() + 8 * 3600_000);
    const { data: todayShift } = await admin
      .from('shifts')
      .insert({
        user_id: emp.id,
        planned_start: todayPlannedStart.toISOString(),
        planned_end: todayPlannedEnd.toISOString(),
        location: LOCATIONS[empIdx % LOCATIONS.length]!,
        status: 'scheduled',
      })
      .select('id')
      .single<{ id: string }>();

    // Keep employees[1] (Sara) and employees[2] (Karim) currently clocked in today (Karim late + on break)
    if ((empIdx === 1 || empIdx === 2) && todayShift) {
      const lateMinToday = empIdx === 2 ? 18 : 0;
      const clockInToday = new Date(todayPlannedStart.getTime() + lateMinToday * 60_000);
      const { data: liveEntry } = await admin
        .from('time_entries')
        .insert({
          user_id: emp.id,
          shift_id: todayShift.id,
          clock_in: clockInToday.toISOString(),
          clock_out: null,
          status: 'pending',
          late_minutes: lateMinToday,
        })
        .select('id')
        .single<{ id: string }>();

      if (empIdx === 2 && liveEntry) {
        await admin.from('breaks').insert({
          time_entry_id: liveEntry.id,
          start_at: new Date(now.getTime() - 12 * 60_000).toISOString(),
          end_at: null,
        });
      }
    }

    // Upcoming shifts
    for (let uIdx = 0; uIdx < upcomingWorkdays.length; uIdx++) {
      const dayOffset = upcomingWorkdays[uIdx]!;
      const plannedStart = utcDateAt(todayMidnight, dayOffset, 9, 0);
      const plannedEnd = utcDateAt(todayMidnight, dayOffset, 17, 0);
      await admin.from('shifts').insert({
        user_id: emp.id,
        planned_start: plannedStart.toISOString(),
        planned_end: plannedEnd.toISOString(),
        location: LOCATIONS[(empIdx + uIdx) % LOCATIONS.length]!,
        status: 'scheduled',
      });
    }
  }

  console.log('Seed completed successfully!');
  console.log('Test Credentials:');
  console.log('  Admin:    admin@timeclock.dev / Admin123!');
  console.log('  Employee: employee@timeclock.dev / Employee123!');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
