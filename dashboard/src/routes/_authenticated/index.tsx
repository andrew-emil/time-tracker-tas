import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import {
  AlertCircle,
  ArrowRight,
  Check,
  Clock,
  Flame,
  Loader2,
  Timer,
  Users,
} from 'lucide-react';
import { useState } from 'react';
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
import { LiveClockedInBoard } from '@/components/dashboard/LiveClockedInBoard';
import { Avatar, EmptyState, ErrorState } from '@/components/ui/Badges';
import {
  PageTransition,
  StaggerContainer,
  StaggerItem,
} from '@/components/ui/MotionPrimitives';
import { KpiCardSkeleton, Skeleton } from '@/components/ui/Skeleton';
import { api, ApiError } from '@/lib/api';
import {
  formatDate,
  formatDurationMinutes,
  formatTime,
  getMondayOfWeek,
} from '@/lib/format';

export const Route = createFileRoute('/_authenticated/')({
  component: OverviewPage,
});

function ChartTooltip({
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

function OverviewPage() {
  const queryClient = useQueryClient();
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const weekFrom = getMondayOfWeek();

  const summaryQuery = useQuery({
    queryKey: ['reports', 'summary', 'overview', weekFrom],
    queryFn: () => api.getReportSummary({ period: 'day', from: weekFrom }),
  });

  const pendingQuery = useQuery({
    queryKey: ['time-entries', 'pending-preview'],
    queryFn: () =>
      api.getTimeEntries({ status: 'pending', page: 1, limit: 6 }),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => {
      setApprovingId(id);
      return api.approveTimeEntry(id);
    },
    onSuccess: () => {
      toast.success('Time entry approved');
      void queryClient.invalidateQueries({ queryKey: ['time-entries'] });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to approve time entry'
      );
    },
    onSettled: () => setApprovingId(null),
  });

  const kpis = summaryQuery.data?.kpis;
  const closedPending = (pendingQuery.data?.data ?? []).filter(
    (entry) => entry.clock_out !== null
  );

  const kpiCards = [
    {
      label: 'Clocked In Now',
      value: kpis ? String(kpis.clockedInNow) : '0',
      sublabel: 'Active shifts right now',
      icon: Users,
      accent:
        'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
    },
    {
      label: 'Hours This Week',
      value: kpis ? `${kpis.totalHours}h` : '0h',
      sublabel: `Since ${formatDate(weekFrom)}`,
      icon: Clock,
      accent:
        'bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-400',
    },
    {
      label: 'Overtime This Week',
      value: kpis ? `${kpis.overtimeHours}h` : '0h',
      sublabel: 'Beyond planned shift duration',
      icon: Flame,
      accent:
        'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
    },
    {
      label: 'Late Arrivals Today',
      value: kpis ? String(kpis.lateArrivalsToday) : '0',
      sublabel: `${kpis?.lateArrivalsCount ?? 0} total this week`,
      icon: AlertCircle,
      accent:
        'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-400',
    },
  ];

  return (
    <PageTransition className="space-y-6">
      {/* KPI Cards */}
      {summaryQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <KpiCardSkeleton key={i} />
          ))}
        </div>
      ) : summaryQuery.isError ? (
        <ErrorState
          message={
            summaryQuery.error instanceof Error
              ? summaryQuery.error.message
              : 'Failed to load dashboard metrics'
          }
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : (
        <StaggerContainer className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <StaggerItem key={card.label}>
                <div className="group rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/90">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {card.label}
                    </span>
                    <div
                      className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="mt-3 font-mono text-2xl font-bold tracking-tight tabular-nums text-slate-900 dark:text-slate-50">
                    {card.value}
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {card.sublabel}
                  </p>
                </div>
              </StaggerItem>
            );
          })}
        </StaggerContainer>
      )}

      {/* Main Grid */}
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* Bonus: Live Supabase Realtime Board */}
          <LiveClockedInBoard />

          {/* Daily Hours & Overtime Chart */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                  This Week&apos;s Hours &amp; Overtime
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Daily net worked hours compared against overtime
                </p>
              </div>
              <Link
                to="/shifts"
                search={{ tab: 'reports', period: 'week' }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700 dark:text-indigo-400"
              >
                Full report
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {summaryQuery.isLoading ? (
              <Skeleton className="h-64 w-full rounded-xl" />
            ) : !summaryQuery.data || summaryQuery.data.byPeriod.length === 0 ? (
              <EmptyState
                icon={Timer}
                title="No hours logged this week yet"
                description="Completed time entries for this week will appear in this chart."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={summaryQuery.data.byPeriod}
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
                      content={<ChartTooltip />}
                      cursor={{ fill: 'rgba(99, 102, 241, 0.06)' }}
                    />
                    <Bar
                      dataKey="totalHours"
                      name="Net Hours"
                      fill="#6366f1"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={38}
                    />
                    <Bar
                      dataKey="overtimeHours"
                      name="Overtime"
                      fill="#f59e0b"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={38}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Pending Approvals */}
        <section className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                Pending Approvals
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Completed shifts awaiting sign-off
              </p>
            </div>
            <Link
              to="/time-entries"
              search={{ status: 'pending', page: 1 }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 transition hover:text-indigo-700 dark:text-indigo-400"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {pendingQuery.isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-18 w-full rounded-xl" />
              ))}
            </div>
          ) : pendingQuery.isError ? (
            <ErrorState
              message={
                pendingQuery.error instanceof Error
                  ? pendingQuery.error.message
                  : 'Unable to load pending entries'
              }
              onRetry={() => void pendingQuery.refetch()}
            />
          ) : closedPending.length === 0 ? (
            <EmptyState
              icon={Check}
              title="All caught up"
              description="There are no completed entries waiting for approval."
            />
          ) : (
            <div className="space-y-2.5">
              {closedPending.map((entry) => {
                const name = entry.employee?.name ?? 'Employee';
                const isApproving = approvingId === entry.id;
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar
                        name={name}
                        avatarUrl={entry.employee?.avatar_url}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {name}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                          {formatDate(entry.clock_in)} •{' '}
                          {formatTime(entry.clock_in)}–{formatTime(entry.clock_out)}
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-[11px]">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {formatDurationMinutes(entry.net_work_minutes)}
                          </span>
                          {entry.break_rule_met === false ? (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                              Break unmet
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isApproving}
                      onClick={() => approveMutation.mutate(entry.id)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-700 active:scale-[0.97] disabled:opacity-60"
                    >
                      {isApproving ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Check className="h-3.5 w-3.5" />
                      )}
                      Approve
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </PageTransition>
  );
}
