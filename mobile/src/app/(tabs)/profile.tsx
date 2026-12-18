import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Radii, Space } from '@/constants/design-tokens';
import { useAuth } from '@/context/auth';
import { useAppTheme, type ThemePreference } from '@/context/theme';
import { api, ApiError } from '@/lib/api';
import { getInitials } from '@/lib/format';
import {
  cancelAllScheduledReminders,
  requestNotificationPermissions,
} from '@/lib/notifications';
import {
  loadNotificationsEnabled,
  saveNotificationsEnabled,
} from '@/lib/storage';

export default function ProfileScreen() {
  const { colors, preference, setPreference } = useAppTheme();
  const { user, logout, refreshUser } = useAuth();

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [notificationsOn, setNotificationsOn] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    void loadNotificationsEnabled().then(setNotificationsOn);
  }, []);

  const handlePickAvatar = async () => {
    setFeedback(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Permission Needed',
        'Allow photo library access to upload a profile avatar.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setUploadingAvatar(true);
    try {
      await api.uploadAvatar(
        asset.uri,
        asset.mimeType ?? 'image/jpeg',
        asset.fileName ?? 'avatar.jpg'
      );
      await refreshUser();
      setFeedback('Profile photo updated.');
    } catch (err) {
      Alert.alert(
        'Upload Failed',
        err instanceof ApiError ? err.message : 'Unable to upload avatar.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleToggleNotifications = async (next: boolean) => {
    if (next) {
      const granted = await requestNotificationPermissions();
      if (!granted) {
        Alert.alert(
          'Notifications Disabled',
          'Enable notifications in device settings to receive shift and break reminders.'
        );
      }
    } else {
      await cancelAllScheduledReminders();
    }
    setNotificationsOn(next);
    await saveNotificationsEnabled(next);
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => void logout(),
      },
    ]);
  };

  const themeOptions: Array<{ value: ThemePreference; label: string }> = [
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
    { value: 'system', label: 'System' },
  ];

  return (
    <SafeAreaView
      edges={['top']}
      style={[styles.safe, { backgroundColor: colors.canvas }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Profile</Text>

        {/* User Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.profileHeader}>
            <Pressable
              onPress={() => void handlePickAvatar()}
              disabled={uploadingAvatar}
              style={styles.avatarWrap}
            >
              {user?.avatarUrl ? (
                <Image
                  source={{ uri: user.avatarUrl }}
                  style={styles.avatarImg}
                  contentFit="cover"
                />
              ) : (
                <View
                  style={[
                    styles.avatarFallback,
                    { backgroundColor: colors.primary },
                  ]}
                >
                  <Text style={styles.avatarInitials}>
                    {getInitials(user?.name ?? 'User')}
                  </Text>
                </View>
              )}

              <View
                style={[
                  styles.cameraBadge,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="camera" size={14} color={colors.primary} />
                )}
              </View>
            </Pressable>

            <View style={styles.userInfo}>
              <Text style={[styles.userName, { color: colors.textPrimary }]}>
                {user?.name ?? 'Employee'}
              </Text>
              <Text style={[styles.userEmail, { color: colors.textSecondary }]}>
                {user?.email ?? ''}
              </Text>
              <View style={styles.badgesRow}>
                <View
                  style={[styles.rolePill, { backgroundColor: colors.primarySoft }]}
                >
                  <Text style={[styles.roleText, { color: colors.primary }]}>
                    {(user?.role ?? 'employee').toUpperCase()}
                  </Text>
                </View>
                <Text style={[styles.targetText, { color: colors.textMuted }]}>
                  Target: {user?.weeklyTargetHours ?? 40}h / week
                </Text>
              </View>
            </View>
          </View>

          {feedback ? (
            <Text style={[styles.feedbackText, { color: colors.emerald }]}>
              {feedback}
            </Text>
          ) : null}
        </View>

        {/* Appearance (Bonus: Dark/Light Theme) */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeader}>
            <Ionicons
              name="contrast-outline"
              size={18}
              color={colors.primary}
            />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
              Appearance
            </Text>
          </View>

          <View
            style={[
              styles.segmentWrap,
              { backgroundColor: colors.surfaceElevated, borderColor: colors.border },
            ]}
          >
            {themeOptions.map((opt) => {
              const active = preference === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => void setPreference(opt.value)}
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
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Notifications (Bonus: Expo Notifications) */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.notifRow}>
            <View style={styles.notifTextCol}>
              <View style={styles.sectionHeader}>
                <Ionicons
                  name="notifications-outline"
                  size={18}
                  color={colors.primary}
                />
                <Text
                  style={[styles.sectionTitle, { color: colors.textPrimary }]}
                >
                  Shift &amp; Break Reminders
                </Text>
              </View>
              <Text style={[styles.notifSub, { color: colors.textSecondary }]}>
                Notify 15 min before shift start and when a break becomes due
              </Text>
            </View>
            <Switch
              value={notificationsOn}
              onValueChange={(v) => void handleToggleNotifications(v)}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>
        </View>

        {/* Sign Out */}
        <Pressable
          onPress={handleLogout}
          style={({ pressed }) => [
            styles.logoutBtn,
            {
              backgroundColor: colors.roseSoft,
              borderColor: colors.rose,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
        >
          <Ionicons name="log-out-outline" size={18} color={colors.rose} />
          <Text style={[styles.logoutText, { color: colors.rose }]}>
            Sign Out
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    padding: Space.lg,
    gap: Space.md,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  card: {
    borderWidth: 1,
    borderRadius: Radii.xl,
    padding: Space.lg,
    gap: Space.md,
  },
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
  },
  avatarWrap: {
    position: 'relative',
  },
  avatarImg: {
    width: 68,
    height: 68,
    borderRadius: 34,
  },
  avatarFallback: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  cameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userInfo: {
    flex: 1,
    gap: 3,
  },
  userName: {
    fontSize: 18,
    fontWeight: '700',
  },
  userEmail: {
    fontSize: 13,
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    marginTop: 4,
  },
  rolePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.full,
  },
  roleText: {
    fontSize: 10,
    fontWeight: '700',
  },
  targetText: {
    fontSize: 12,
    fontWeight: '500',
  },
  feedbackText: {
    fontSize: 12,
    fontWeight: '600',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  segmentWrap: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    alignItems: 'center',
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Space.md,
  },
  notifTextCol: {
    flex: 1,
    gap: 4,
  },
  notifSub: {
    fontSize: 12,
    lineHeight: 17,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: Radii.lg,
    paddingVertical: 14,
    marginTop: Space.sm,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
