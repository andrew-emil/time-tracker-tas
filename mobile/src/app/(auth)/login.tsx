import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Radii, Space } from '@/constants/design-tokens';
import { useAuth } from '@/context/auth';
import { useAppTheme } from '@/context/theme';
import { ApiError } from '@/lib/api';

export default function LoginScreen() {
  const { colors } = useAppTheme();
  const { login, expiredNotice, clearExpiredNotice } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleLogin = async () => {
    setErrorMsg(null);
    clearExpiredNotice();
    if (!email.trim() || !password) {
      setErrorMsg('Please enter both email and password.');
      return;
    }

    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to sign in.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemoCredentials = () => {
    setEmail('employee@timeclock.dev');
    setPassword('Employee123!');
    setErrorMsg(null);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.canvas }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.brandRow}>
            <View style={[styles.logoBox, { backgroundColor: colors.primary }]}>
              <Ionicons name="time" size={26} color="#FFFFFF" />
            </View>
            <View>
              <Text style={[styles.brandName, { color: colors.textPrimary }]}>
                Chrono
              </Text>
              <Text style={[styles.brandTag, { color: colors.textSecondary }]}>
                Mobile Time Clock
              </Text>
            </View>
          </View>

          {expiredNotice ? (
            <View
              style={[
                styles.banner,
                { backgroundColor: colors.amberSoft, borderColor: colors.amber },
              ]}
            >
              <Ionicons name="alert-circle" size={18} color={colors.amber} />
              <Text style={[styles.bannerText, { color: colors.amber }]}>
                {expiredNotice}
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.heading, { color: colors.textPrimary }]}>
              Welcome back
            </Text>
            <Text style={[styles.subheading, { color: colors.textSecondary }]}>
              Sign in to clock in, track breaks, and view your shifts.
            </Text>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Email
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Ionicons name="mail-outline" size={18} color={colors.textMuted} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="employee@timeclock.dev"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.input, { color: colors.textPrimary }]}
                />
              </View>
            </View>

            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Password
              </Text>
              <View
                style={[
                  styles.inputWrap,
                  {
                    backgroundColor: colors.surfaceElevated,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={colors.textMuted}
                />
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textMuted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  style={[styles.input, { color: colors.textPrimary }]}
                />
                <Pressable onPress={() => setShowPassword((p) => !p)} hitSlop={8}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={18}
                    color={colors.textMuted}
                  />
                </Pressable>
              </View>
            </View>

            <View style={styles.forgotRow}>
              <Link href="/(auth)/forgot-password" asChild>
                <Pressable>
                  <Text style={[styles.linkText, { color: colors.primary }]}>
                    Forgot password?
                  </Text>
                </Pressable>
              </Link>
            </View>

            {errorMsg ? (
              <View
                style={[
                  styles.errorBox,
                  { backgroundColor: colors.roseSoft, borderColor: colors.rose },
                ]}
              >
                <Text style={[styles.errorText, { color: colors.rose }]}>
                  {errorMsg}
                </Text>
              </View>
            ) : null}

            <Pressable
              onPress={() => void handleLogin()}
              disabled={submitting}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: colors.primary,
                  opacity: submitting || pressed ? 0.85 : 1,
                },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>Sign In</Text>
              )}
            </Pressable>

            <Pressable onPress={fillDemoCredentials} style={styles.demoBtn}>
              <Text style={[styles.demoBtnText, { color: colors.primary }]}>
                Fill demo employee credentials
              </Text>
            </Pressable>
          </View>

          <View style={styles.footerRow}>
            <Text style={[styles.footerText, { color: colors.textSecondary }]}>
              New to Chrono?{' '}
            </Text>
            <Link href="/(auth)/register" asChild>
              <Pressable>
                <Text style={[styles.linkText, { color: colors.primary }]}>
                  Create an account
                </Text>
              </Pressable>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: Space.xl,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.md,
    marginBottom: Space.xl,
  },
  logoBox: {
    width: 48,
    height: 48,
    borderRadius: Radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  brandTag: {
    fontSize: 13,
    fontWeight: '500',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    padding: Space.md,
    borderRadius: Radii.md,
    borderWidth: 1,
    marginBottom: Space.md,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  card: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: Space.xl,
  },
  heading: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  subheading: {
    fontSize: 14,
    marginTop: 4,
    marginBottom: Space.lg,
  },
  fieldGroup: {
    marginBottom: Space.md,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    borderWidth: 1,
    borderRadius: Radii.md,
    paddingHorizontal: Space.md,
    height: 48,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
  forgotRow: {
    alignItems: 'flex-end',
    marginBottom: Space.md,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  errorBox: {
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Space.md,
    marginBottom: Space.md,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
  },
  primaryBtn: {
    height: 50,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  demoBtn: {
    marginTop: Space.md,
    alignItems: 'center',
    paddingVertical: 6,
  },
  demoBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: Space.xl,
  },
  footerText: {
    fontSize: 14,
  },
});
