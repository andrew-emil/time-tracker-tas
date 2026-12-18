import { useQuery } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { motion } from 'framer-motion';
import {
  BarChart3,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  MapPin,
  Plus,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { toast } from 'sonner';
import { z } from 'zod';
import { ShiftModal } from '@/components/shifts/ShiftModal';
import {
  Avatar,
  EmptyState,
  ErrorState,
} from '@/components/ui/Badges';
import { PageTransition } from '@/components/ui/MotionPrimitives';
import { ShiftGridSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { api, ApiError } from '@/lib/api';
import {
  addDays,
  formatShortDay,
  formatTime,
  getMondayOfWeek,
} from '@/lib/format';
import type { ShiftWithEmployee } from '@/types/api';

const shiftsSearchSchema = z.object({
  tab: z.enum(['planner', 'reports']).default('planner'),
  weekStart: z.string().optional(),
  period: z.enum(['day', 'week', 'month']).default('week'),
  userId: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
});

export const Route = createFileRoute('/_authenticated/shifts')({
  validateSearch: (search) => {
    const parsed = shiftsSearchSchema.safeParse(search);
    return parsed.success ? parsed.data : { tab: 'planner' as const, period: 'week' as const };
  },
  component: ShiftsAndReportsPage,
});

function ReportTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95">
      <div className="font-semibold text-slate-900 dark:text-slate-100">{label}</div>
      <div className="mt-1.5 space-y-1">
        {payload.map((item, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              {item.name}
            </span>
            <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {item.value ?? 0}h
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ShiftsAndReportsPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  const activeWeekStart = search.weekStart ?? getMondayOfWeek();
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(activeWeekStart, i)),
    [activeWeekStart]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<ShiftWithEmployee | null>(null);
  const [prefillUserId, setPrefillUserId] = useState<string | undefined>(undefined);
  const [prefillDate, setPrefillDate] = useState<string | undefined>(undefined);
  const [exporting, setExporting] = useState(false);

  const employeesQuery = useQuery({
    queryKey: ['employees'],
    queryFn: api.getEmployees,
  });

  const shiftsQuery = useQuery({
    queryKey: ['shifts', activeWeekStart, search.userId],
    queryFn: () =>
      api.getShifts({
        weekStart: activeWeekStart,
        userId: search.userId,
      }),
    enabled: search.tab === 'planner',
  });

  const reportQuery = useQuery({
    queryKey: ['reports', 'summary', search.period, search.from, search.to, search.userId],
    queryFn: () =>
      api.getReportSummary({
        period: search.period,
        from: search.from,
        to: search.to,
        userId: search.userId,
      }),
    enabled: search.tab === 'reports',
  });

  const updateSearch = (patch: Partial<typeof search>) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        ...patch,
      }),
    });
  };

  const openCreateModal = (userId?: string, date?: string) => {
    setEditingShift(null);
    setPrefillUserId(userId);
    setPrefillDate(date);
    setModalOpen(true);
  };

  const openEditModal = (shift: ShiftWithEmployee) => {
    setEditingShift(shift);
    setPrefillUserId(undefined);
    setPrefillDate(undefined);
    setModalOpen(true);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const result = await api.exportReportCsv({
        period: search.period,
        from: search.from,
        to: search.to,
        userId: search.userId,
      });
      toast.success(`Exported ${result.filename}`);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to export CSV report'
      );
    } finally {
      setExporting(false);
    }
  };

  const employees = employeesQuery.data ?? [];
  const plannerEmployees = search.userId
    ? employees.filter((e) => e.id === search.userId)
    : employees.filter((e) => e.role === 'employee');

  const shiftsByUserAndDay = useMemo(() => {
    const map = new Map<string, ShiftWithEmployee[]>();
    for (const s of shiftsQuery.data ?? []) {
      const dayKey = s.planned_start.slice(0, 10);
      const key = `${s.user_id}::${dayKey}`;
      const list = map.get(key) ?? [];
      list.push(s);
      map.set(key, list);
    }
    return map;
  }, [shiftsQuery.data]);

  return (
    <PageTransition className="space-y-5">
      {/* Top Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex rounded-2xl border border-slate-200/80 bg-white p-1 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {(
            [
              { id: 'planner', label: 'Weekly Shift Planner', icon: CalendarDays },
              { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
            ] as const
          ).map((tab) => {
            const active = search.tab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => updateSearch({ tab: tab.id })}
                className={`relative flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {active ? (
                  <motion.div
                    layoutId="shifts-reports-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-xl bg-indigo-50 ring-1 ring-indigo-500/20 dark:bg-indigo-500/15 dark:ring-indigo-400/25"
                  />
                ) : null}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {search.tab === 'planner' ? (
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-500/20 transition hover:bg-indigo-700 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            New Shift
          </button>
        ) : (
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98] disabled:opacity-60 dark:bg-indigo-600 dark:hover:bg-indigo-700"
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Export CSV
          </button>
        )}
      </div>

      {search.tab === 'planner' ? (
        <div className="space-y-4">
          {/* Planner Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  updateSearch({ weekStart: addDays(activeWeekStart, -7) })
                }
                aria-label="Previous week"
                className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => updateSearch({ weekStart: getMondayOfWeek() })}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                This Week
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSearch({ weekStart: addDays(activeWeekStart, 7) })
                }
                aria-label="Next week"
                className="rounded-xl border border-slate-200 p-2 text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <span className="ml-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                {formatShortDay(weekDays[0]!)} – {formatShortDay(weekDays[6]!)}
              </span>
            </div>

            <select
              value={search.userId ?? ''}
              onChange={(e) =>
                updateSearch({ userId: e.target.value || undefined })
              }
              aria-label="Filter shifts by employee"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">All Employees</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </div>

          {/* Weekly Grid */}
          {shiftsQuery.isLoading || employeesQuery.isLoading ? (
            <ShiftGridSkeleton />
          ) : shiftsQuery.isError ? (
            <ErrorState
              message={
                shiftsQuery.error instanceof Error
                  ? shiftsQuery.error.message
                  : 'Failed to load weekly shifts'
              }
              onRetry={() => void shiftsQuery.refetch()}
            />
          ) : plannerEmployees.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No employees found"
              description="Employees will appear on the weekly shift planner once added."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
              <div className="min-w-[920px]">
                {/* Header Row */}
                <div className="grid grid-cols-8 border-b border-slate-200/80 bg-slate-50/70 text-xs font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
                  <div className="px-4 py-3">Employee</div>
                  {weekDays.map((day) => (
                    <div
                      key={day}
                      className="border-l border-slate-200/60 px-3 py-3 text-center dark:border-slate-800"
                    >
                      {formatShortDay(day)}
                    </div>
                  ))}
                </div>

                {/* Employee Rows */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {plannerEmployees.map((emp) => (
                    <div key={emp.id} className="grid grid-cols-8">
                      <div className="flex items-center gap-2.5 px-4 py-3">
                        <Avatar
                          name={emp.name}
                          avatarUrl={emp.avatarUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {emp.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {emp.weeklyTargetHours}h target
                          </div>
                        </div>
                      </div>

                      {weekDays.map((day) => {
                        const cellShifts =
                          shiftsByUserAndDay.get(`${emp.id}::${day}`) ?? [];
                        return (
                          <div
                            key={day}
                            className="group relative flex min-h-[78px] flex-col gap-1.5 border-l border-slate-100 p-2 transition-colors hover:bg-slate-50/70 dark:border-slate-800 dark:hover:bg-slate-800/30"
                          >
                            {cellShifts.map((shift) => (
                              <button
                                key={shift.id}
                                type="button"
                                onClick={() => openEditModal(shift)}
                                className="w-full rounded-xl border border-indigo-200/80 bg-indigo-50/80 p-2 text-left transition hover:border-indigo-300 hover:bg-indigo-100/80 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:hover:bg-indigo-500/25"
                              >
                                <div className="font-mono text-[11px] font-semibold tabular-nums text-indigo-900 dark:text-indigo-200">
                                  {formatTime(shift.planned_start)}–
                                  {formatTime(shift.planned_end)}
                                </div>
                                <div className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-medium text-indigo-700/80 dark:text-indigo-300/80">
                                  <MapPin className="h-2.5 w-2.5 shrink-0" />
                                  <span className="truncate">{shift.location}</span>
                                </div>
                              </button>
                            ))}

                            <button
                              type="button"
                              onClick={() => openCreateModal(emp.id, day)}
                              title={`Add shift for ${emp.name} on ${day}`}
                              className="mt-auto flex items-center justify-center rounded-lg border border-dashed border-transparent py-1 text-[11px] font-medium text-slate-400 opacity-0 transition group-hover:border-slate-300 group-hover:opacity-100 hover:text-indigo-600 dark:group-hover:border-slate-700 dark:hover:text-indigo-400"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Reports Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(['day', 'week', 'month'] as const).map((period) => (
                  <button
                    key={period}
                    type="button"
                    onClick={() => updateSearch({ period })}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${
                      search.period === period
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {period}
                  </button>
                ))}
              </div>

              <input
                type="date"
                value={search.from ?? ''}
                onChange={(e) =>
                  updateSearch({ from: e.target.value || undefined })
                }
                aria-label="Report start date"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={search.to ?? ''}
                onChange={(e) =>
                  updateSearch({ to: e.target.value || undefined })
                }
                aria-label="Report end date"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              />
            </div>

            <select
              value={search.userId ?? ''}
              onChange={(e) =>
                updateSearch({ userId: e.target.value || undefined })
              }
              aria-label="Filter report by employee"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">All Employees</option>
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>
          </div>

          {reportQuery.isLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-72 w-full rounded-2xl" />
              <Skeleton className="h-64 w-full rounded-2xl" />
            </div>
          ) : reportQuery.isError ? (
            <ErrorState
              message={
                reportQuery.error instanceof Error
                  ? reportQuery.error.message
                  : 'Failed to generate report'
              }
              onRetry={() => void reportQuery.refetch()}
            />
          ) : (
            <>
              {/* Chart */}
              <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                      Hours &amp; Overtime Breakdown
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Total: <strong className="font-mono">{reportQuery.data?.kpis.totalHours ?? 0}h</strong>{' '}
                      • Overtime:{' '}
                      <strong className="font-mono text-amber-600 dark:text-amber-400">
                        {reportQuery.data?.kpis.overtimeHours ?? 0}h
                      </strong>{' '}
                      • Late arrivals:{' '}
                      <strong className="font-mono text-rose-600 dark:text-rose-400">
                        {reportQuery.data?.kpis.lateArrivalsCount ?? 0}
                      </strong>
                    </p>
                  </div>
                </div>

                {!reportQuery.data || reportQuery.data.byPeriod.length === 0 ? (
                  <EmptyState
                    icon={BarChart3}
                    title="No report data in selected range"
                    description="Adjust the date range or period grouping to view hours and overtime."
                  />
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={reportQuery.data.byPeriod}
                        margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="rgba(148, 163, 184, 0.2)"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: '#94a3b8' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fontSize: 11, fill: '#94a3b8' }}
                          axisLine={false}
                          tickLine={false}
                          unit="h"
                        />
                        <Tooltip
                          content={<ReportTooltip />}
                          cursor={{ fill: 'rgba(99, 102, 241, 0.06)' }}
                        />
                        <Bar
                          dataKey="totalHours"
                          name="Total Hours"
                          fill="#6366f1"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={42}
                        />
                        <Bar
                          dataKey="overtimeHours"
                          name="Overtime"
                          fill="#f59e0b"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={42}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              {/* Employee Breakdown Table */}
              <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
                <div className="border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50">
                    Employee Summary
                  </h2>
                </div>
                {!reportQuery.data || reportQuery.data.byEmployee.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={BarChart3}
                      title="No employee entries in this period"
                      description="Select a wider date range to inspect employee totals."
                    />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] border-collapse text-left">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                          <th className="px-5 py-3">Employee</th>
                          <th className="px-5 py-3">Entries</th>
                          <th className="px-5 py-3">Total Hours</th>
                          <th className="px-5 py-3">Overtime</th>
                          <th className="px-5 py-3">Late Arrivals</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                        {reportQuery.data.byEmployee.map((row) => (
                          <tr
                            key={row.userId}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-5 py-3.5">
                              <div className="flex items-center gap-2.5">
                                <Avatar name={row.name} size="sm" />
                                <div>
                                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                                    {row.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {row.email}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="px-5 py-3.5 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                              {row.entryCount}
                            </td>
                            <td className="px-5 py-3.5 font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {row.totalHours}h
                            </td>
                            <td className="px-5 py-3.5 font-mono font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                              {row.overtimeHours}h
                            </td>
                            <td className="px-5 py-3.5">
                              <span
                                className={`inline-flex rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                  row.lateArrivals > 0
                                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'
                                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
                                }`}
                              >
                                {row.lateArrivals}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      <ShiftModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        employees={employees}
        editingShift={editingShift}
        defaultUserId={prefillUserId}
        defaultDate={prefillDate}
      />
    </PageTransition>
  );
}
