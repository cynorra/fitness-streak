import React from 'react';
import { StyleSheet, View, ViewStyle, Pressable } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';

interface GlassCardProps {
  children: React.ReactNode;
  style?: ViewStyle;
  gradientColors?: readonly [string, string, ...string[]];
  borderColor?: string;
  onPress?: () => void;
  interactive?: boolean;
}

export default function GlassCard({
  children,
  style,
  gradientColors,
  borderColor = 'rgba(255, 255, 255, 0.07)',
  onPress,
  interactive = false,
}: GlassCardProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    if (interactive || onPress) {
      scale.value = withSpring(0.98, { damping: 20, stiffness: 300 });
    }
  };

  const handlePressOut = () => {
    if (interactive || onPress) {
      scale.value = withSpring(1, { damping: 15, stiffness: 300 });
    }
  };

  const handlePress = () => {
    if (onPress) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      onPress();
    }
  };

  const Container = onPress || interactive ? Animated.createAnimatedComponent(Pressable) : Animated.View;

  return (
    <Container
      style={[animatedStyle, style]}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress ? handlePress : undefined}
    >
      <View style={[styles.glass, { borderColor }]}>
        {children}
      </View>
    </Container>
  );
}

const styles = StyleSheet.create({
  glass: {
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
    padding: 16,
    overflow: 'hidden',
  },
});
