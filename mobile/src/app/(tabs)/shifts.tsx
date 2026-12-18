import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListScreenSkeleton } from '@/components/Skeleton';
import { EmptyStateView, ErrorStateView } from '@/components/StateViews';
import { Radii, Space } from '@/constants/design-tokens';
import { useAppTheme } from '@/context/theme';
import { api } from '@/lib/api';
import {
  formatDurationMinutes,
  formatShortDay,
  formatTime,
  isSameLocalDay,
} from '@/lib/format';
import { scheduleShiftReminders } from '@/lib/notifications';
import type { Shift } from '@/types/api';

export default function ShiftsScreen() {
  const { colors } = useAppTheme();

  const todayIso = new Date().toISOString().slice(0, 10);

  const shiftsQuery = useQuery({
    queryKey: ['my-shifts', 'upcoming', todayIso],
    queryFn: () => api.getMyShifts({ from: todayIso }),
  });

  useEffect(() => {
    if (shiftsQuery.data && shiftsQuery.data.length > 0) {
      void scheduleShiftReminders(shiftsQuery.data);
    }
  }, [shiftsQuery.data]);

  const renderItem = ({ item }: { item: Shift }) => {
    const dateParts = formatShortDay(item.planned_start);
    const isToday = isSameLocalDay(item.planned_start);
    const durationMin = Math.max(
      0,
      Math.floor((Date.parse(item.planned_end) - Date.parse(item.planned_start)) / 60_000)
    );

    return (
      <View
        style={[
          styles.card,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View
          style={[
            styles.dateBadge,
            {
              backgroundColor: isToday ? colors.primary : colors.surfaceElevated,
            },
          ]}
        >
          <Text
            style={[
              styles.weekday,
              { color: isToday ? '#FFFFFF' : colors.textMuted },
            ]}
          >
            {dateParts.weekday.toUpperCase()}
          </Text>
          <Text
            style={[
              styles.dayNum,
              { color: isToday ? '#FFFFFF' : colors.textPrimary },
            ]}
          >
            {dateParts.day}
          </Text>
          <Text
            style={[
              styles.monthText,
              { color: isToday ? 'rgba(255,255,255,0.85)' : colors.textSecondary },
            ]}
          >
            {dateParts.month}
          </Text>
        </View>

        <View style={styles.details}>
          <View style={styles.topRow}>
            <Text style={[styles.timeText, { color: colors.textPrimary }]}>
              {formatTime(item.planned_start)} – {formatTime(item.planned_end)}
            </Text>
            {isToday ? (
              <View
                style={[styles.todayPill, { backgroundColor: colors.primarySoft }]}
              >
                <Text style={[styles.todayText, { color: colors.primary }]}>
                  Today
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.metaRow}>
            <Ionicons
              name="location-outline"
              size={14}
              color={colors.textSecondary}
            />
            <Text style={[styles.metaText, { color: colors.textSecondary }]}>
              {item.location}
            </Text>
          </View>

          <View style={styles.metaRow}>
            <Ionicons name="time-outline" size={14} color={colors.textMuted} />
            <Text style={[styles.metaText, { color: colors.textMuted }]}>
              {formatDurationMinutes(durationMin)} scheduled
            </Text>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.canvas }]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>
          Upcoming Shifts
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Your planned schedule and locations
        </Text>
      </View>

      {shiftsQuery.isLoading ? (
        <ListScreenSkeleton count={4} />
      ) : shiftsQuery.isError ? (
        <View style={styles.padded}>
          <ErrorStateView
            message={
              shiftsQuery.error instanceof Error
                ? shiftsQuery.error.message
                : 'Failed to load upcoming shifts.'
            }
            onRetry={() => void shiftsQuery.refetch()}
          />
        </View>
      ) : (
        <FlatList
          data={shiftsQuery.data ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={shiftsQuery.isRefetching}
              onRefresh={() => void shiftsQuery.refetch()}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyStateView
              icon="calendar-clear-outline"
              title="No upcoming shifts"
              subtitle="Scheduled shifts assigned by your manager will appear here."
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
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  padded: {
    padding: Space.lg,
  },
  listContent: {
    padding: Space.lg,
    gap: Space.md,
    flexGrow: 1,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: Radii.lg,
    padding: Space.md,
    gap: Space.md,
  },
  dateBadge: {
    width: 60,
    height: 68,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekday: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  dayNum: {
    fontSize: 20,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    marginVertical: 1,
  },
  monthText: {
    fontSize: 11,
    fontWeight: '600',
  },
  details: {
    flex: 1,
    gap: 4,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.sm,
  },
  timeText: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  todayPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.full,
  },
  todayText: {
    fontSize: 11,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontSize: 13,
    fontWeight: '500',
  },
});
