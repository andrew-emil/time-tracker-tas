import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListScreenSkeleton } from '@/components/Skeleton';
import { EmptyStateView, ErrorStateView } from '@/components/StateViews';
import { StatusBadge } from '@/components/StatusBadge';
import { Radii, Space } from '@/constants/design-tokens';
import { useAppTheme } from '@/context/theme';
import { api } from '@/lib/api';
import {
  formatDate,
  formatDurationMinutes,
  formatTime,
  getIsoWeekKey,
} from '@/lib/format';
import type { TimeEntry } from '@/types/api';

type GroupMode = 'day' | 'week';

interface WeekSummary {
  weekStart: string;
  totalMinutes: number;
  overtimeMinutes: number;
  entries: TimeEntry[];
}

export default function HistoryScreen() {
  const { colors } = useAppTheme();
  const [mode, setMode] = useState<GroupMode>('day');

  const entriesQuery = useInfiniteQuery({
    queryKey: ['my-entries', 'history'],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => api.getMyEntries({ page: pageParam, limit: 20 }),
    getNextPageParam: (lastPage) =>
      lastPage.pagination.page < lastPage.pagination.totalPages
        ? lastPage.pagination.page + 1
        : undefined,
  });

  const allEntries = useMemo(
    () => entriesQuery.data?.pages.flatMap((p) => p.data) ?? [],
    [entriesQuery.data]
  );

  const totals = useMemo(() => {
    let totalMinutes = 0;
    let overtimeMinutes = 0;
    for (const e of allEntries) {
      totalMinutes += e.net_work_minutes ?? 0;
      overtimeMinutes += e.overtimeMinutes ?? 0;
    }
    return { totalMinutes, overtimeMinutes };
  }, [allEntries]);

  const weekGroups = useMemo<WeekSummary[]>(() => {
    const map = new Map<string, WeekSummary>();
    for (const entry of allEntries) {
      const weekStart = getIsoWeekKey(entry.clock_in);
      const bucket = map.get(weekStart) ?? {
        weekStart,
        totalMinutes: 0,
        overtimeMinutes: 0,
        entries: [],
      };
      bucket.totalMinutes += entry.net_work_minutes ?? 0;
      bucket.overtimeMinutes += entry.overtimeMinutes ?? 0;
      bucket.entries.push(entry);
      map.set(weekStart, bucket);
    }
    return Array.from(map.values()).sort((a, b) =>
      b.weekStart.localeCompare(a.weekStart)
    );
  }, [allEntries]);

  const renderDayCard = ({ item }: { item: TimeEntry }) => (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.cardTop}>
        <View>
          <Text style={[styles.dateTitle, { color: colors.textPrimary }]}>
            {formatDate(item.clock_in)}
          </Text>
          <Text style={[styles.timeRange, { color: colors.textSecondary }]}>
            {formatTime(item.clock_in)} →{' '}
            {item.clock_out ? formatTime(item.clock_out) : 'Active'}
          </Text>
        </View>
        <StatusBadge variant={item.status} />
      </View>

      <View style={styles.metricsRow}>
        <View
          style={[styles.metricChip, { backgroundColor: colors.surfaceElevated }]}
        >
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
            HOURS
          </Text>
          <Text style={[styles.metricVal, { color: colors.textPrimary }]}>
            {item.clock_out
              ? formatDurationMinutes(item.net_work_minutes)
              : 'In progress'}
          </Text>
        </View>

        <View
          style={[styles.metricChip, { backgroundColor: colors.surfaceElevated }]}
        >
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
            OVERTIME
          </Text>
          <Text
            style={[
              styles.metricVal,
              {
                color:
                  item.overtimeMinutes > 0 ? colors.amber : colors.textPrimary,
              },
            ]}
          >
            {formatDurationMinutes(item.overtimeMinutes)}
          </Text>
        </View>

        <View
          style={[styles.metricChip, { backgroundColor: colors.surfaceElevated }]}
        >
          <Text style={[styles.metricLabel, { color: colors.textMuted }]}>
            BREAK
          </Text>
          <Text style={[styles.metricVal, { color: colors.textPrimary }]}>
            {item.taken_break_minutes}m
          </Text>
        </View>
      </View>

      {item.break_rule_met === false ? (
        <View
          style={[styles.noteBox, { backgroundColor: colors.amberSoft }]}
        >
          <Ionicons name="warning-outline" size={14} color={colors.amber} />
          <Text style={[styles.noteText, { color: colors.amber }]}>
            Break requirement ({item.required_break_minutes}m) was not met
          </Text>
        </View>
      ) : null}

      {item.correction_note ? (
        <View
          style={[styles.noteBox, { backgroundColor: colors.indigoSoft }]}
        >
          <Ionicons name="create-outline" size={14} color={colors.indigo} />
          <Text style={[styles.noteText, { color: colors.indigo }]}>
            Note: {item.correction_note}
          </Text>
        </View>
      ) : null}
    </View>
  );

  const renderWeekCard = ({ item }: { item: WeekSummary }) => (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <View style={styles.cardTop}>
        <View>
          <Text style={[styles.dateTitle, { color: colors.textPrimary }]}>
            Week of {formatDate(`${item.weekStart}T00:00:00Z`)}
          </Text>
          <Text style={[styles.timeRange, { color: colors.textSecondary }]}>
            {item.entries.length} shift{item.entries.length > 1 ? 's' : ''}
          </Text>
        </View>
        <View style={styles.weekTotals}>
          <Text style={[styles.weekHours, { color: colors.textPrimary }]}>
            {formatDurationMinutes(item.totalMinutes)}
          </Text>
          {item.overtimeMinutes > 0 ? (
            <Text style={[styles.weekOt, { color: colors.amber }]}>
              +{formatDurationMinutes(item.overtimeMinutes)} OT
            </Text>
          ) : null}
        </View>
      </View>

      <View style={[styles.weekEntries, { borderTopColor: colors.border }]}>
        {item.entries.map((entry) => (
          <View key={entry.id} style={styles.weekEntryRow}>
            <Text style={[styles.weekEntryDate, { color: colors.textSecondary }]}>
              {formatDate(entry.clock_in)}
            </Text>
            <Text style={[styles.weekEntryHours, { color: colors.textPrimary }]}>
              {formatDurationMinutes(entry.net_work_minutes)}
            </Text>
            <StatusBadge variant={entry.status} />
          </View>
        ))}
      </View>
    </View>
  );

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.canvas }]}
    >
      <View style={styles.header}>
        <View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>
            Time History
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            Total {formatDurationMinutes(totals.totalMinutes)} • Overtime{' '}
            {formatDurationMinutes(totals.overtimeMinutes)}
          </Text>
        </View>

        <View
          style={[
            styles.segmentWrap,
            { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
          ]}
        >
          {(['day', 'week'] as const).map((g) => {
            const active = mode === g;
            return (
              <Pressable
                key={g}
                onPress={() => setMode(g)}
                style={[
                  styles.segmentBtn,
                  active ? { backgroundColor: colors.surface } : undefined,
                ]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    { color: active ? colors.textPrimary : colors.textMuted },
                  ]}
                >
                  {g === 'day' ? 'By Day' : 'By Week'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {entriesQuery.isLoading ? (
        <ListScreenSkeleton count={4} />
      ) : entriesQuery.isError ? (
        <View style={styles.padded}>
          <ErrorStateView
            message={
              entriesQuery.error instanceof Error
                ? entriesQuery.error.message
                : 'Unable to load time history.'
            }
            onRetry={() => void entriesQuery.refetch()}
          />
        </View>
      ) : mode === 'day' ? (
        <FlatList
          data={allEntries}
          keyExtractor={(item) => item.id}
          renderItem={renderDayCard}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={entriesQuery.isRefetching}
              onRefresh={() => void entriesQuery.refetch()}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyStateView
              icon="time-outline"
              title="No time entries yet"
              subtitle="Clock in from the Clock tab to start recording your work hours."
            />
          }
          ListFooterComponent={
            entriesQuery.hasNextPage ? (
              <Pressable
                onPress={() => void entriesQuery.fetchNextPage()}
                disabled={entriesQuery.isFetchingNextPage}
                style={[
                  styles.loadMoreBtn,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                {entriesQuery.isFetchingNextPage ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Text style={[styles.loadMoreText, { color: colors.primary }]}>
                    Load older entries
                  </Text>
                )}
              </Pressable>
            ) : undefined
          }
        />
      ) : (
        <FlatList
          data={weekGroups}
          keyExtractor={(item) => item.weekStart}
          renderItem={renderWeekCard}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={entriesQuery.isRefetching}
              onRefresh={() => void entriesQuery.refetch()}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyStateView
              icon="calendar-outline"
              title="No weekly summaries yet"
              subtitle="Once you log shifts, your weekly totals and overtime will appear here."
            />
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    paddingHorizontal: Space.lg,
    paddingTop: Space.md,
    paddingBottom: Space.sm,
    gap: Space.md,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  segmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: Radii.sm,
    alignItems: 'center',
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  padded: { padding: Space.lg },
  listContent: {
    padding: Space.lg,
    gap: Space.md,
    flexGrow: 1,
  },
  card: {
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Space.md,
    gap: Space.md,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  dateTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  timeRange: {
    fontSize: 13,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  metricsRow: {
    flexDirection: 'row',
    gap: Space.sm,
  },
  metricChip: {
    flex: 1,
    borderRadius: Radii.md,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  metricVal: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginTop: 2,
  },
  noteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  noteText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  weekTotals: {
    alignItems: 'flex-end',
  },
  weekHours: {
    fontSize: 16,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  weekOt: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  weekEntries: {
    borderTopWidth: 1,
    paddingTop: Space.sm,
    gap: Space.sm,
  },
  weekEntryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weekEntryDate: {
    flex: 1,
    fontSize: 13,
  },
  weekEntryHours: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    marginRight: Space.sm,
  },
  loadMoreBtn: {
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  loadMoreText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
