import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useAppTheme } from '@/context/theme';

interface ClockHeroButtonProps {
  isClockedIn: boolean;
  isOnBreak: boolean;
  loading: boolean;
  onPress: () => void;
}

export function ClockHeroButton({
  isClockedIn,
  isOnBreak,
  loading,
  onPress,
}: ClockHeroButtonProps) {
  const { colors } = useAppTheme();
  const pressScale = useSharedValue(1);
  const pulseScale = useSharedValue(1);
  const pulseOpacity = useSharedValue(0.45);

  useEffect(() => {
    if (isClockedIn) {
      pulseScale.value = withRepeat(
        withTiming(1.18, { duration: 1800, easing: Easing.out(Easing.ease) }),
        -1,
        false
      );
      pulseOpacity.value = withRepeat(
        withTiming(0, { duration: 1800, easing: Easing.out(Easing.ease) }),
        -1,
        false
      );
    } else {
      pulseScale.value = 1;
      pulseOpacity.value = 0;
    }
  }, [isClockedIn, pulseOpacity, pulseScale]);

  const buttonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pressScale.value }],
  }));

  const pulseAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseScale.value }],
    opacity: pulseOpacity.value,
  }));

  const bgColor = isClockedIn
    ? isOnBreak
      ? colors.amber
      : colors.rose
    : colors.emerald;

  const ringColor = isClockedIn
    ? isOnBreak
      ? colors.amber
      : colors.rose
    : colors.emerald;

  const handlePress = () => {
    if (loading) return;
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onPress();
  };

  return (
    <View style={styles.wrapper}>
      {isClockedIn ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulseRing,
            { borderColor: ringColor },
            pulseAnimatedStyle,
          ]}
        />
      ) : null}

      <Animated.View style={buttonAnimatedStyle}>
        <Pressable
          onPress={handlePress}
          onPressIn={() => {
            pressScale.value = withSpring(0.95, { damping: 16, stiffness: 320 });
          }}
          onPressOut={() => {
            pressScale.value = withSpring(1, { damping: 14, stiffness: 280 });
          }}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel={isClockedIn ? 'Clock Out' : 'Clock In'}
          style={[
            styles.circle,
            {
              backgroundColor: bgColor,
              shadowColor: bgColor,
            },
          ]}
        >
          {loading ? (
            <ActivityIndicator size="large" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons
                name={isClockedIn ? 'stop-circle-outline' : 'play-circle-outline'}
                size={40}
                color="#FFFFFF"
              />
              <Text style={styles.mainLabel}>
                {isClockedIn ? 'Clock Out' : 'Clock In'}
              </Text>
              <Text style={styles.subLabel}>
                {isClockedIn ? 'Tap to end shift' : 'Tap to start shift'}
              </Text>
            </>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: 210,
    height: 210,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  pulseRing: {
    position: 'absolute',
    width: 184,
    height: 184,
    borderRadius: 92,
    borderWidth: 3,
  },
  circle: {
    width: 184,
    height: 184,
    borderRadius: 92,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 10,
  },
  mainLabel: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
    marginTop: 6,
    letterSpacing: -0.3,
  },
  subLabel: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
});
