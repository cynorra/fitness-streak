import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Text, Image, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  runOnJS,
} from 'react-native-reanimated';
import { theme } from '../lib/theme';

interface Props {
  isReady: boolean;
  onAnimationComplete?: () => void;
}

/** Calm launch screen: warm background, logo and name. No glow, no gradient. */
export default function AnimatedSplashScreen({ isReady, onAnimationComplete }: Props) {
  const { width } = useWindowDimensions();
  const [removedFromDOM, setRemovedFromDOM] = useState(false);

  const containerOpacity = useSharedValue(1);
  const logoOpacity = useSharedValue(0);
  const textOpacity = useSharedValue(0);

  useEffect(() => {
    logoOpacity.value = withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) });
    textOpacity.value = withDelay(200, withTiming(1, { duration: 450 }));
  }, []);

  useEffect(() => {
    if (!isReady) return;
    const timer = setTimeout(() => {
      containerOpacity.value = withTiming(
        0,
        { duration: 300, easing: Easing.inOut(Easing.quad) },
        (finished) => {
          if (finished) runOnJS(handleComplete)();
        }
      );
    }, 500);
    return () => clearTimeout(timer);
  }, [isReady]);

  const handleComplete = () => {
    setRemovedFromDOM(true);
    if (onAnimationComplete) onAnimationComplete();
  };

  const containerAnim = useAnimatedStyle(() => ({ opacity: containerOpacity.value }));
  const logoAnim = useAnimatedStyle(() => ({ opacity: logoOpacity.value }));
  const textAnim = useAnimatedStyle(() => ({ opacity: textOpacity.value }));

  if (removedFromDOM) return null;

  const logoSize = Math.min(width * 0.3, 120);

  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.container, containerAnim]}>
      <Animated.View style={logoAnim}>
        <Image
          source={require('../assets/icon.png')}
          style={{ width: logoSize, height: logoSize, borderRadius: Math.round(logoSize * 0.24) }}
          resizeMode="contain"
        />
      </Animated.View>
      <Animated.View style={[styles.titleRow, textAnim]}>
        <Text style={styles.title}>Dietitian</Text>
        <Text style={styles.titleAccent}>Fit</Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    zIndex: 99999,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.bg,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
  },
  title: { color: theme.text, fontSize: 26, fontWeight: '800', letterSpacing: 0.3 },
  titleAccent: { color: theme.primary, fontSize: 26, fontWeight: '800', letterSpacing: 0.3 },
});
