import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { formatTime } from './format';
import { loadNotificationsEnabled } from './storage';
import type { Shift } from '@/types/api';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) return true;
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function scheduleShiftReminders(shifts: Shift[]): Promise<void> {
  if (Platform.OS === 'web') return;
  const enabled = await loadNotificationsEnabled();
  if (!enabled) return;

  const granted = await requestNotificationPermissions();
  if (!granted) return;

  // Replace existing shift reminders cleanly
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const req of scheduled) {
    if (req.content.data?.kind === 'shift-reminder') {
      await Notifications.cancelScheduledNotificationAsync(req.identifier);
    }
  }

  const nowMs = Date.now();
  const upcoming = shifts
    .filter((s) => s.status === 'scheduled' && Date.parse(s.planned_start) > nowMs)
    .slice(0, 5);

  for (const shift of upcoming) {
    const triggerMs = Date.parse(shift.planned_start) - 15 * 60_000;
    if (triggerMs <= nowMs + 5_000) continue;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Upcoming Shift in 15 min',
        body: `Shift at ${shift.location} starts at ${formatTime(shift.planned_start)}.`,
        data: { kind: 'shift-reminder', shiftId: shift.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(triggerMs),
      },
    });
  }
}

export async function scheduleBreakDueReminder(
  clockInIso: string,
  minWorkMinutes: number,
  requiredBreakMinutes: number
): Promise<void> {
  if (Platform.OS === 'web') return;
  const enabled = await loadNotificationsEnabled();
  if (!enabled) return;

  const granted = await requestNotificationPermissions();
  if (!granted) return;

  await cancelBreakReminders();

  const triggerMs = Date.parse(clockInIso) + minWorkMinutes * 60_000;
  if (triggerMs <= Date.now() + 5_000) return;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'Break Reminder',
      body: `You've reached ${Math.round(
        minWorkMinutes / 60
      )}h on shift. A ${requiredBreakMinutes}-minute break is required.`,
      data: { kind: 'break-reminder' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(triggerMs),
    },
  });
}

export async function cancelBreakReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const req of scheduled) {
    if (req.content.data?.kind === 'break-reminder') {
      await Notifications.cancelScheduledNotificationAsync(req.identifier);
    }
  }
}

export async function cancelAllScheduledReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelAllScheduledNotificationsAsync();
}
