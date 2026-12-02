import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Kept for backwards compatibility; cards no longer glow. */
  accent?: string;
  radius?: number;
  padding?: number;
  contentStyle?: StyleProp<ViewStyle>;
};

/** Plain card: flat fill with a thin border. */
export default function GradientCard({ children, style, radius = 16, padding = 16, contentStyle }: Props) {
  return (
    <View style={[{ borderRadius: radius, backgroundColor: '#151920', borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)' }, style]}>
      <View style={[{ borderRadius: radius, padding }, contentStyle]}>{children}</View>
    </View>
  );
}

export const cardSurface = StyleSheet.create({
  glass: {
    backgroundColor: '#151920',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
  },
});
