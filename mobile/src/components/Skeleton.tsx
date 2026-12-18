import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Radii, Space } from '@/constants/design-tokens';
import { useAppTheme } from '@/context/theme';

export function SkeletonBox({
  width,
  height,
  borderRadius = Radii.md,
  style,
}: {
  width: DimensionValue;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
}) {
  const { colors, colorScheme } = useAppTheme();
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.85, { duration: 850 }), -1, true);
  }, [opacity]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: colorScheme === 'dark' ? '#1E293B' : '#E2E8F0',
          borderColor: colors.border,
        },
        animStyle,
        style,
      ]}
    />
  );
}

export function ClockScreenSkeleton() {
  return (
    <View style={styles.container}>
      <SkeletonBox width={180} height={22} />
      <SkeletonBox width={130} height={14} style={{ marginTop: 8 }} />
      <View style={styles.heroCenter}>
        <SkeletonBox width={184} height={184} borderRadius={92} />
      </View>
      <View style={styles.row}>
        <SkeletonBox width="48%" height={116} borderRadius={Radii.lg} />
        <SkeletonBox width="48%" height={116} borderRadius={Radii.lg} />
      </View>
      <SkeletonBox width="100%" height={92} borderRadius={Radii.lg} style={{ marginTop: 16 }} />
    </View>
  );
}

export function ListScreenSkeleton({ count = 4 }: { count?: number }) {
  return (
    <View style={styles.list}>
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonBox key={i} width="100%" height={94} borderRadius={Radii.lg} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: Space.lg,
  },
  heroCenter: {
    alignItems: 'center',
    marginVertical: Space.xl,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Space.md,
  },
  list: {
    padding: Space.lg,
    gap: Space.md,
  },
});
