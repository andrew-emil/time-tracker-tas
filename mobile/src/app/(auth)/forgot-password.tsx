import { Ionicons } from '@expo/vector-icons';
import { Link, useRouter } from 'expo-router';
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
import { useAppTheme } from '@/context/theme';
import { api, ApiError } from '@/lib/api';

export default function ForgotPasswordScreen() {
  const { colors } = useAppTheme();
  const router = useRouter();

  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    setErrorMsg(null);
    if (!email.trim().includes('@')) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.forgotPassword(email);
      setSentMessage(res.message);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to send password reset email.'
      );
    } finally {
      setSubmitting(false);
    }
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
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.heading, { color: colors.textPrimary }]}>
              Reset Password
            </Text>
            <Text style={[styles.subheading, { color: colors.textSecondary }]}>
              Enter your account email and we will send a Supabase password reset link.
            </Text>

            {sentMessage ? (
              <View style={styles.sentWrap}>
                <View
                  style={[
                    styles.successBox,
                    {
                      backgroundColor: colors.emeraldSoft,
                      borderColor: colors.emerald,
                    },
                  ]}
                >
                  <Ionicons
                    name="checkmark-circle"
                    size={20}
                    color={colors.emerald}
                  />
                  <Text style={[styles.successText, { color: colors.emerald }]}>
                    {sentMessage}
                  </Text>
                </View>

                <Pressable
                  onPress={() => router.replace('/(auth)/login')}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={styles.primaryBtnText}>Back to Sign In</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>
                    Email Address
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
                      name="mail-outline"
                      size={18}
                      color={colors.textMuted}
                    />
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
                  onPress={() => void handleSubmit()}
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
                    <Text style={styles.primaryBtnText}>Send Reset Email</Text>
                  )}
                </Pressable>
              </>
            )}
          </View>

          <View style={styles.footerRow}>
            <Link href="/(auth)/login" asChild>
              <Pressable>
                <Text style={[styles.linkText, { color: colors.primary }]}>
                  ← Back to Sign In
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
    lineHeight: 20,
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
  sentWrap: {
    gap: Space.lg,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Space.sm,
    borderWidth: 1,
    borderRadius: Radii.md,
    padding: Space.md,
  },
  successText: {
    flex: 1,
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
  footerRow: {
    alignItems: 'center',
    marginTop: Space.xl,
  },
  linkText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
