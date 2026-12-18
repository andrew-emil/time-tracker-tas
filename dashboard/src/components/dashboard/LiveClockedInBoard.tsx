import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Coffee, MapPin, Radio, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Avatar, EmptyState, ErrorState } from '@/components/ui/Badges';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatElapsedSeconds, formatTime } from '@/lib/format';
import { supabase } from '@/lib/supabase';
import type { Break, Shift, ShiftEmployeeRef } from '@/types/api';

interface LiveEntryRow {
  id: string;
  user_id: string;
  clock_in: string;
  late_minutes: number;
  employee: ShiftEmployeeRef | null;
  shift: Pick<Shift, 'id' | 'planned_start' | 'planned_end' | 'location'> | null;
  breaks: Pick<Break, 'id' | 'start_at' | 'end_at'>[];
}

async function fetchActiveEntries(): Promise<LiveEntryRow[]> {
  const { data, error } = await supabase
    .from('time_entries')
    .select(
      'id, user_id, clock_in, late_minutes, employee:profiles!time_entries_user_id_fkey(id, name, email, avatar_url), shift:shifts(id, planned_start, planned_end, location), breaks(id, start_at, end_at)'
    )
    .is('clock_out', null)
    .order('clock_in', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []) as unknown as LiveEntryRow[];
}

export function LiveClockedInBoard() {
  const queryClient = useQueryClient();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [realtimeStatus, setRealtimeStatus] = useState<'connecting' | 'live'>('connecting');

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['live-clocked-in'],
    queryFn: fetchActiveEntries,
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const channel = supabase
      .channel('live-clocked-in-board')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'time_entries' },
        (payload) => {
          void queryClient.invalidateQueries({ queryKey: ['live-clocked-in'] });
          void queryClient.invalidateQueries({ queryKey: ['reports'] });
          void queryClient.invalidateQueries({ queryKey: ['time-entries'] });

          if (payload.eventType === 'INSERT') {
            toast.info('Live update: an employee just clocked in');
          } else if (
            payload.eventType === 'UPDATE' &&
            payload.new &&
            (payload.new as { clock_out?: string | null }).clock_out
          ) {
            toast.info('Live update: an employee clocked out');
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'breaks' },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['live-clocked-in'] });
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setRealtimeStatus('live');
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900/90">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Who Is Clocked In
            </h2>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20">
              <Radio className="h-3 w-3 animate-pulse" />
              {realtimeStatus === 'live' ? 'Realtime' : 'Syncing'}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Live active shifts and running break timers via Supabase Realtime
          </p>
        </div>

        <div className="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {isLoading ? '—' : `${data?.length ?? 0} active`}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between rounded-xl border border-slate-100 p-3.5 dark:border-slate-800"
            >
              <div className="flex items-center gap-3">
                <Skeleton className="h-9 w-9 rounded-full" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              <Skeleton className="h-6 w-20" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <ErrorState
          message={
            error instanceof Error ? error.message : 'Unable to load live attendance board.'
          }
          onRetry={() => void refetch()}
        />
      ) : !data || data.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No one is currently clocked in"
          description="Active punches from the mobile app will appear here automatically in real time."
        />
      ) : (
        <div className="space-y-2.5">
          <AnimatePresence initial={false}>
            {data.map((entry) => {
              const activeBreak = (entry.breaks ?? []).find((b) => b.end_at === null);
              const name = entry.employee?.name ?? 'Team Member';
              return (
                <motion.div
                  key={entry.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.2 }}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/60 px-4 py-3 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:bg-slate-800/70"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar
                      name={name}
                      avatarUrl={entry.employee?.avatar_url}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {name}
                        </span>
                        {entry.late_minutes > 0 ? (
                          <span className="rounded-md bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300">
                            +{entry.late_minutes}m late
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span>In at {formatTime(entry.clock_in)}</span>
                        {entry.shift?.location ? (
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3 w-3" />
                            {entry.shift.location}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {activeBreak ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300">
                        <Coffee className="h-3.5 w-3.5 animate-pulse" />
                        On Break ({formatElapsedSeconds(activeBreak.start_at, nowMs)})
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                        Working
                      </span>
                    )}

                    <div className="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-slate-900 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-100 dark:ring-slate-700">
                      {formatElapsedSeconds(entry.clock_in, nowMs)}
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
