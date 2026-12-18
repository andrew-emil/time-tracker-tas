import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ClockHeroButton } from '@/components/ClockHeroButton';
import { ClockScreenSkeleton } from '@/components/Skeleton';
import { ErrorStateView } from '@/components/StateViews';
import { StatusBadge } from '@/components/StatusBadge';
import { Radii, Space } from '@/constants/design-tokens';
import { useAuth } from '@/context/auth';
import { useAppTheme } from '@/context/theme';
import { api, ApiError } from '@/lib/api';
import {
  formatDate,
  formatDurationMinutes,
  formatElapsedMinutesSeconds,
  formatElapsedSeconds,
  formatTime,
  isSameLocalDay,
} from '@/lib/format';
import {
  cancelBreakReminders,
  scheduleBreakDueReminder,
} from '@/lib/notifications';
import type { Break, TimeEntry } from '@/types/api';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function ClockScreen() {
  const { colors } = useAppTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionBanner, setActionBanner] = useState<{
    type: 'warning' | 'error' | 'success';
    text: string;
  } | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const entriesQuery = useQuery({
    queryKey: ['my-entries', 'clock-screen'],
    queryFn: () => api.getMyEntries({ page: 1, limit: 15 }),
  });

  const shiftsQuery = useQuery({
    queryKey: ['my-shifts', 'today'],
    queryFn: () => {
      const today = new Date().toISOString().slice(0, 10);
      return api.getMyShifts({ from: today });
    },
  });

  const rulesQuery = useQuery({
    queryKey: ['break-rules'],
    queryFn: api.getBreakRules,
  });

  const entries = entriesQuery.data?.data ?? [];
  const activeEntry: TimeEntry | undefined = entries.find(
    (e) => e.clock_out === null
  );
  const activeBreak: Break | undefined = activeEntry?.breaks.find(
    (b) => b.end_at === null
  );

  const todaysCompletedEntries = useMemo(
    () => entries.filter((e) => e.clock_out !== null && isSameLocalDay(e.clock_in)),
    [entries]
  );

  const todaysShift = useMemo(() => {
    if (activeEntry?.shift) return activeEntry.shift;
    return (shiftsQuery.data ?? []).find((s) => isSameLocalDay(s.planned_start)) ?? null;
  }, [activeEntry, shiftsQuery.data]);

  const rules = rulesQuery.data ?? [];

  // Compute live elapsed minutes & break compliance while clocked in
  const liveStats = useMemo(() => {
    if (!activeEntry) {
      const completedMinutes = todaysCompletedEntries.reduce(
        (sum, e) => sum + (e.net_work_minutes ?? 0),
        0
      );
      return {
        grossMinutes: 0,
        takenBreakMinutes: 0,
        netMinutes: completedMinutes,
        violatedRule: null as { required: number; thresholdHours: number } | null,
      };
    }

    const grossMs = Math.max(0, nowMs - Date.parse(activeEntry.clock_in));
    const grossMinutes = Math.floor(grossMs / 60_000);

    let takenBreakMs = 0;
    for (const b of activeEntry.breaks) {
      const endMs = b.end_at ? Date.parse(b.end_at) : nowMs;
      takenBreakMs += Math.max(0, endMs - Date.parse(b.start_at));
    }
    const takenBreakMinutes = Math.floor(takenBreakMs / 60_000);
    const netMinutes = Math.max(0, grossMinutes - takenBreakMinutes);

    let applicable: { min_work_minutes: number; required_break_minutes: number } | null =
      null;
    for (const r of rules) {
      if (grossMinutes >= r.min_work_minutes) {
        if (!applicable || r.min_work_minutes > applicable.min_work_minutes) {
          applicable = r;
        }
      }
    }

    const violatedRule =
      applicable && takenBreakMinutes < applicable.required_break_minutes
        ? {
            required: applicable.required_break_minutes,
            thresholdHours: Math.round(applicable.min_work_minutes / 60),
          }
        : null;

    return { grossMinutes, takenBreakMinutes, netMinutes, violatedRule };
  }, [activeEntry, nowMs, rules, todaysCompletedEntries]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['my-entries'] });
    void queryClient.invalidateQueries({ queryKey: ['my-shifts'] });
  };

  const clockInMutation = useMutation({
    mutationFn: api.clockIn,
    onSuccess: (entry) => {
      setActionBanner({ type: 'success', text: 'Clocked in successfully.' });
      const firstRule = rules[0];
      if (firstRule) {
        void scheduleBreakDueReminder(
          entry.clock_in,
          firstRule.min_work_minutes,
          firstRule.required_break_minutes
        );
      }
      invalidateAll();
    },
    onError: (err) => {
      setActionBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to clock in.',
      });
    },
  });

  const clockOutMutation = useMutation({
    mutationFn: api.clockOut,
    onSuccess: (res) => {
      void cancelBreakReminders();
      if (res.breakSummary.warning) {
        setActionBanner({ type: 'warning', text: res.breakSummary.warning });
      } else {
        setActionBanner({
          type: 'success',
          text: `Clocked out • ${formatDurationMinutes(
            res.breakSummary.netWorkMinutes
          )} worked.`,
        });
      }
      invalidateAll();
    },
    onError: (err) => {
      setActionBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to clock out.',
      });
    },
  });

  const startBreakMutation = useMutation({
    mutationFn: (entryId: string) => api.startBreak(entryId),
    onSuccess: () => {
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setActionBanner(null);
      invalidateAll();
    },
    onError: (err) => {
      setActionBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to start break.',
      });
    },
  });

  const endBreakMutation = useMutation({
    mutationFn: (breakId: string) => api.endBreak(breakId),
    onSuccess: (res) => {
      if (Platform.OS !== 'web') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
      setActionBanner({
        type: 'success',
        text: `Break ended (${res.durationMinutes} min).`,
      });
      invalidateAll();
    },
    onError: (err) => {
      setActionBanner({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to end break.',
      });
    },
  });

  const handleRefresh = () => {
    setActionBanner(null);
    void entriesQuery.refetch();
    void shiftsQuery.refetch();
    void rulesQuery.refetch();
  };

  const isLoading = entriesQuery.isLoading || shiftsQuery.isLoading;
  const isError = entriesQuery.isError;
  const isRefreshing =
    entriesQuery.isRefetching || shiftsQuery.isRefetching;
  const firstName = user?.name.split(' ')[0] ?? 'there';

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.canvas }]}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {isLoading ? (
          <ClockScreenSkeleton />
        ) : isError ? (
          <View style={styles.padded}>
            <ErrorStateView
              message={
                entriesQuery.error instanceof Error
                  ? entriesQuery.error.message
                  : 'Unable to sync your time clock.'
              }
              onRetry={handleRefresh}
            />
          </View>
        ) : (
          <View style={styles.padded}>
            {/* Header */}
            <View style={styles.headerRow}>
              <View>
                <Text style={[styles.greeting, { color: colors.textPrimary }]}>
                  {getGreeting()}, {firstName}
                </Text>
                <Text style={[styles.dateText, { color: colors.textSecondary }]}>
                  {formatDate(new Date().toISOString())}
                </Text>
              </View>
              <StatusBadge
                variant={
                  activeBreak ? 'on-break' : activeEntry ? 'working' : 'off-duty'
                }
              />
            </View>

            {/* Feedback Banner */}
            {actionBanner ? (
              <View
                style={[
                  styles.banner,
                  {
                    backgroundColor:
                      actionBanner.type === 'warning'
                        ? colors.amberSoft
                        : actionBanner.type === 'error'
                          ? colors.roseSoft
                          : colors.emeraldSoft,
                    borderColor:
                      actionBanner.type === 'warning'
                        ? colors.amber
                        : actionBanner.type === 'error'
                          ? colors.rose
                          : colors.emerald,
                  },
                ]}
              >
                <Ionicons
                  name={
                    actionBanner.type === 'warning'
                      ? 'warning-outline'
                      : actionBanner.type === 'error'
                        ? 'alert-circle-outline'
                        : 'checkmark-circle-outline'
                  }
                  size={18}
                  color={
                    actionBanner.type === 'warning'
                      ? colors.amber
                      : actionBanner.type === 'error'
                        ? colors.rose
                        : colors.emerald
                  }
                />
                <Text
                  style={[
                    styles.bannerText,
                    {
                      color:
                        actionBanner.type === 'warning'
                          ? colors.amber
                          : actionBanner.type === 'error'
                            ? colors.rose
                            : colors.emerald,
                    },
                  ]}
                >
                  {actionBanner.text}
                </Text>
              </View>
            ) : null}

            {/* Live Break Rule Unmet Warning */}
            {liveStats.violatedRule ? (
              <View
                style={[
                  styles.banner,
                  { backgroundColor: colors.amberSoft, borderColor: colors.amber },
                ]}
              >
                <Ionicons name="warning" size={18} color={colors.amber} />
                <Text style={[styles.bannerText, { color: colors.amber }]}>
                  Break required: {liveStats.violatedRule.required}m required after{' '}
                  {liveStats.violatedRule.thresholdHours}h (taken{' '}
                  {liveStats.takenBreakMinutes}m).
                </Text>
              </View>
            ) : null}

            {/* Hero Clock Button & Live Timer */}
            <View
              style={[
                styles.heroCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <ClockHeroButton
                isClockedIn={Boolean(activeEntry)}
                isOnBreak={Boolean(activeBreak)}
                loading={clockInMutation.isPending || clockOutMutation.isPending}
                onPress={() => {
                  if (activeEntry) {
                    clockOutMutation.mutate();
                  } else {
                    clockInMutation.mutate();
                  }
                }}
              />

              <View style={styles.timerReadout}>
                <Text style={[styles.timerLabel, { color: colors.textMuted }]}>
                  {activeEntry ? 'ELAPSED SHIFT TIME' : 'TODAY LOGGED'}
                </Text>
                <Text style={[styles.timerValue, { color: colors.textPrimary }]}>
                  {activeEntry
                    ? formatElapsedSeconds(activeEntry.clock_in, nowMs)
                    : formatDurationMinutes(liveStats.netMinutes)}
                </Text>
              </View>

              {/* Break Controls when clocked in */}
              {activeEntry ? (
                <View
                  style={[
                    styles.breakPanel,
                    {
                      backgroundColor: colors.surfaceElevated,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.breakInfo}>
                    <Ionicons
                      name="cafe-outline"
                      size={18}
                      color={activeBreak ? colors.amber : colors.textSecondary}
                    />
                    <View>
                      <Text
                        style={[styles.breakTitle, { color: colors.textPrimary }]}
                      >
                        {activeBreak ? 'Break Running' : 'Shift Break'}
                      </Text>
                      <Text
                        style={[styles.breakSub, { color: colors.textSecondary }]}
                      >
                        {activeBreak
                          ? `Elapsed ${formatElapsedMinutesSeconds(
                              activeBreak.start_at,
                              nowMs
                            )}`
                          : `${liveStats.takenBreakMinutes}m taken today`}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    disabled={
                      startBreakMutation.isPending || endBreakMutation.isPending
                    }
                    onPress={() => {
                      if (activeBreak) {
                        endBreakMutation.mutate(activeBreak.id);
                      } else {
                        startBreakMutation.mutate(activeEntry.id);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.breakBtn,
                      {
                        backgroundColor: activeBreak
                          ? colors.amber
                          : colors.primary,
                        opacity: pressed ? 0.85 : 1,
                      },
                    ]}
                  >
                    {startBreakMutation.isPending || endBreakMutation.isPending ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.breakBtnText}>
                        {activeBreak ? 'End Break' : 'Start Break'}
                      </Text>
                    )}
                  </Pressable>
                </View>
              ) : null}
            </View>

            {/* Today's Planned vs Actual Side-by-Side */}
            <View style={styles.sideBySide}>
              <View
                style={[
                  styles.halfCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.cardHeader}>
                  <Ionicons
                    name="calendar-outline"
                    size={15}
                    color={colors.primary}
                  />
                  <Text style={[styles.cardLabel, { color: colors.textMuted }]}>
                    PLANNED SHIFT
                  </Text>
                </View>
                {todaysShift ? (
                  <>
                    <Text
                      style={[styles.cardMainValue, { color: colors.textPrimary }]}
                    >
                      {formatTime(todaysShift.planned_start)} –{' '}
                      {formatTime(todaysShift.planned_end)}
                    </Text>
                    <View style={styles.locRow}>
                      <Ionicons
                        name="location-outline"
                        size={13}
                        color={colors.textSecondary}
                      />
                      <Text
                        numberOfLines={1}
                        style={[styles.cardMeta, { color: colors.textSecondary }]}
                      >
                        {todaysShift.location}
                      </Text>
                    </View>
                  </>
                ) : (
                  <Text style={[styles.emptyMeta, { color: colors.textMuted }]}>
                    No shift scheduled for today
                  </Text>
                )}
              </View>

              <View
                style={[
                  styles.halfCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <View style={styles.cardHeader}>
                  <Ionicons
                    name="stopwatch-outline"
                    size={15}
                    color={colors.emerald}
                  />
                  <Text style={[styles.cardLabel, { color: colors.textMuted }]}>
                    ACTUAL TIME
                  </Text>
                </View>
                {activeEntry ? (
                  <>
                    <Text
                      style={[styles.cardMainValue, { color: colors.textPrimary }]}
                    >
                      In {formatTime(activeEntry.clock_in)}
                    </Text>
                    <Text
                      style={[
                        styles.cardMeta,
                        {
                          color:
                            activeEntry.late_minutes > 0
                              ? colors.rose
                              : colors.emerald,
                        },
                      ]}
                    >
                      {activeEntry.late_minutes > 0
                        ? `+${activeEntry.late_minutes}m late`
                        : 'On time'}
                    </Text>
                  </>
                ) : todaysCompletedEntries.length > 0 ? (
                  <>
                    <Text
                      style={[styles.cardMainValue, { color: colors.textPrimary }]}
                    >
                      {formatDurationMinutes(liveStats.netMinutes)}
                    </Text>
                    <Text style={[styles.cardMeta, { color: colors.textSecondary }]}>
                      {todaysCompletedEntries.length} shift
                      {todaysCompletedEntries.length > 1 ? 's' : ''} logged
                    </Text>
                  </>
                ) : (
                  <Text style={[styles.emptyMeta, { color: colors.textMuted }]}>
                    Not clocked in yet today
                  </Text>
                )}
              </View>
            </View>

            {/* Break Rules */}
            <View
              style={[
                styles.rulesCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.cardHeader}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={16}
                  color={colors.primary}
                />
                <Text style={[styles.rulesTitle, { color: colors.textPrimary }]}>
                  Break Rules
                </Text>
              </View>
              {rules.length === 0 ? (
                <Text style={[styles.cardMeta, { color: colors.textMuted }]}>
                  Standard break rules apply.
                </Text>
              ) : (
                <View style={styles.rulesList}>
                  {rules.map((r) => (
                    <View key={r.id} style={styles.ruleRow}>
                      <View
                        style={[
                          styles.ruleDot,
                          { backgroundColor: colors.primary },
                        ]}
                      />
                      <Text
                        style={[styles.ruleText, { color: colors.textSecondary }]}
                      >
                        {r.required_break_minutes} min break required after{' '}
                        {Math.round(r.min_work_minutes / 60)}h worked
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: Space.xl },
  padded: { padding: Space.lg, gap: Space.md },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.md,
  },
  greeting: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  dateText: {
    fontSize: 13,
    marginTop: 2,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Space.md,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  heroCard: {
    borderWidth: 1,
    borderRadius: Radii.xl,
    padding: Space.xl,
    alignItems: 'center',
  },
  timerReadout: {
    alignItems: 'center',
    marginTop: Space.md,
  },
  timerLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  timerValue: {
    fontSize: 32,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginTop: 4,
    letterSpacing: -0.5,
  },
  breakPanel: {
    marginTop: Space.lg,
    width: '100%',
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  breakInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    flex: 1,
  },
  breakTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  breakSub: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  breakBtn: {
    paddingHorizontal: Space.md,
    paddingVertical: Space.sm,
    borderRadius: Radii.md,
    minWidth: 100,
    alignItems: 'center',
  },
  breakBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  sideBySide: {
    flexDirection: 'row',
    gap: Space.md,
  },
  halfCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Space.md,
    minHeight: 110,
    justifyContent: 'space-between',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  cardMainValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: Space.sm,
  },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  cardMeta: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  emptyMeta: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: Space.sm,
  },
  rulesCard: {
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Space.md,
    gap: Space.sm,
  },
  rulesTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  rulesList: {
    gap: 6,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
  },
  ruleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  ruleText: {
    fontSize: 13,
  },
});
