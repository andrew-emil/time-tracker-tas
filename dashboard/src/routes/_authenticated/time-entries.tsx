import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute, useNavigate } from '@tanstack/react-router';
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Filter,
  Loader2,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { CorrectEntryModal } from '@/components/time-entries/CorrectEntryModal';
import {
  Avatar,
  EmptyState,
  ErrorState,
  StatusBadge,
} from '@/components/ui/Badges';
import { PageTransition } from '@/components/ui/MotionPrimitives';
import { TableRowSkeleton } from '@/components/ui/Skeleton';
import { api, ApiError } from '@/lib/api';
import {
  formatDate,
  formatDurationMinutes,
  formatTime,
} from '@/lib/format';
import type { TimeEntry, TimeEntryStatus } from '@/types/api';

const timeEntriesSearchSchema = z.object({
  userId: z.string().optional(),
  date: z.string().optional(),
  status: z.enum(['pending', 'approved', 'corrected']).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export const Route = createFileRoute('/_authenticated/time-entries')({
  validateSearch: (search) => {
    const parsed = timeEntriesSearchSchema.safeParse(search);
    return parsed.success ? parsed.data : { page: 1 };
  },
  component: TimeEntriesPage,
});

const STATUS_TABS: Array<{ value: TimeEntryStatus | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'corrected', label: 'Corrected' },
];

function TimeEntriesPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const queryClient = useQueryClient();

  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const employeesQuery = useQuery({
    queryKey: ['employees'],
    queryFn: api.getEmployees,
  });

  const entriesQuery = useQuery({
    queryKey: ['time-entries', search],
    queryFn: () =>
      api.getTimeEntries({
        userId: search.userId,
        date: search.date,
        status: search.status,
        page: search.page,
        limit: 15,
      }),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => {
      setApprovingId(id);
      return api.approveTimeEntry(id);
    },
    onSuccess: () => {
      toast.success('Entry approved');
      void queryClient.invalidateQueries({ queryKey: ['time-entries'] });
      void queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to approve entry'
      );
    },
    onSettled: () => setApprovingId(null),
  });

  const updateSearch = (patch: Partial<typeof search>) => {
    void navigate({
      search: (prev) => ({
        ...prev,
        ...patch,
        page: patch.page ?? 1,
      }),
    });
  };

  const resetFilters = () => {
    void navigate({
      search: { page: 1 },
    });
  };

  const entries = entriesQuery.data?.data ?? [];
  const pagination = entriesQuery.data?.pagination;

  return (
    <PageTransition className="space-y-5">
      {/* Filter Bar */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <Filter className="h-3.5 w-3.5" />
              Filters
            </div>

            <select
              value={search.userId ?? ''}
              onChange={(e) =>
                updateSearch({ userId: e.target.value || undefined })
              }
              aria-label="Filter by employee"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">All Employees</option>
              {(employeesQuery.data ?? []).map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.name}
                </option>
              ))}
            </select>

            <input
              type="date"
              value={search.date ?? ''}
              onChange={(e) =>
                updateSearch({ date: e.target.value || undefined })
              }
              aria-label="Filter by date"
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none transition focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            />

            <div className="flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {STATUS_TABS.map((tab) => {
                const active = (search.status ?? 'all') === tab.value;
                return (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() =>
                      updateSearch({
                        status: tab.value === 'all' ? undefined : tab.value,
                      })
                    }
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-slate-100'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {search.userId || search.date || search.status ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          ) : null}
        </div>
      </section>

      {/* Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
        {entriesQuery.isError ? (
          <div className="p-6">
            <ErrorState
              message={
                entriesQuery.error instanceof Error
                  ? entriesQuery.error.message
                  : 'Unable to load time entries'
              }
              onRetry={() => void entriesQuery.refetch()}
            />
          </div>
        ) : !entriesQuery.isLoading && entries.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Clock}
              title="No matching time entries"
              description="Try adjusting your employee, date, or status filters."
              action={
                search.userId || search.date || search.status ? (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Clear filters
                  </button>
                ) : undefined
              }
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200/80 bg-slate-50/70 text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Date &amp; Shift</th>
                  <th className="px-4 py-3">Clock In / Out</th>
                  <th className="px-4 py-3">Break</th>
                  <th className="px-4 py-3">Net / OT</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm dark:divide-slate-800/80">
                {entriesQuery.isLoading
                  ? Array.from({ length: 6 }).map((_, i) => (
                      <TableRowSkeleton key={i} columns={7} />
                    ))
                  : entries.map((entry) => {
                      const name = entry.employee?.name ?? 'Employee';
                      const isApproving = approvingId === entry.id;
                      const isOpen = entry.clock_out === null;
                      return (
                        <tr
                          key={entry.id}
                          className="transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar
                                name={name}
                                avatarUrl={entry.employee?.avatar_url}
                                size="md"
                              />
                              <div className="min-w-0">
                                <div className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                                  {name}
                                </div>
                                <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                  {entry.employee?.email ?? ''}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="text-xs font-medium text-slate-800 dark:text-slate-200">
                              {formatDate(entry.clock_in)}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {entry.shift
                                ? `${entry.shift.location} (${formatTime(
                                    entry.shift.planned_start
                                  )}–${formatTime(entry.shift.planned_end)})`
                                : 'Unscheduled'}
                            </div>
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="font-mono text-xs font-medium tabular-nums text-slate-900 dark:text-slate-100">
                              {formatTime(entry.clock_in)} →{' '}
                              {isOpen ? (
                                <span className="font-sans font-semibold text-emerald-600 dark:text-emerald-400">
                                  Active
                                </span>
                              ) : (
                                formatTime(entry.clock_out)
                              )}
                            </div>
                            {entry.late_minutes > 0 ? (
                              <span className="mt-1 inline-block rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                                +{entry.late_minutes}m late
                              </span>
                            ) : null}
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                              {entry.taken_break_minutes}m
                              {entry.required_break_minutes > 0
                                ? ` / ${entry.required_break_minutes}m req`
                                : ''}
                            </div>
                            {entry.break_rule_met === false ? (
                              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                <AlertTriangle className="h-3 w-3" />
                                Rule unmet
                              </span>
                            ) : null}
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                              {formatDurationMinutes(entry.net_work_minutes)}
                            </div>
                            {entry.overtimeMinutes > 0 ? (
                              <div className="font-mono text-[11px] font-medium tabular-nums text-amber-600 dark:text-amber-400">
                                +{formatDurationMinutes(entry.overtimeMinutes)} OT
                              </div>
                            ) : null}
                          </td>

                          <td className="px-4 py-3.5">
                            <StatusBadge status={entry.status} />
                            {entry.correction_note ? (
                              <p
                                title={entry.correction_note}
                                className="mt-1 max-w-[180px] truncate text-[11px] text-slate-500 dark:text-slate-400"
                              >
                                {entry.correction_note}
                              </p>
                            ) : null}
                          </td>

                          <td className="px-4 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingEntry(entry)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Pencil className="h-3 w-3" />
                                Correct
                              </button>

                              {!isOpen && entry.status !== 'approved' ? (
                                <button
                                  type="button"
                                  disabled={isApproving}
                                  onClick={() => approveMutation.mutate(entry.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-700 active:scale-[0.97] disabled:opacity-60"
                                >
                                  {isApproving ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Check className="h-3 w-3" />
                                  )}
                                  Approve
                                </button>
                              ) : null}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination && pagination.total > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              Page <strong className="text-slate-800 dark:text-slate-200">{pagination.page}</strong> of{' '}
              <strong className="text-slate-800 dark:text-slate-200">{pagination.totalPages}</strong>{' '}
              ({pagination.total} entries)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => updateSearch({ page: pagination.page - 1 })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => updateSearch({ page: pagination.page + 1 })}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <CorrectEntryModal
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
      />
    </PageTransition>
  );
}
