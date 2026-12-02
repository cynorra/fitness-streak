import React from 'react';
import { View, Image, ImageStyle } from 'react-native';

interface DietitianFitLogoProps {
  size?: number;
  /** Kept for backwards compatibility; the logo no longer pulses or glows. */
  animated?: boolean;
  style?: ImageStyle;
}

/** DietitianFit logo (assets/icon.png): a rounded D with a leaf, on green. */
export default function DietitianFitLogo({ size = 48, style }: DietitianFitLogoProps) {
  return (
    <View style={{ width: size, height: size }}>
      <Image
        source={require('../assets/icon.png')}
        style={[{ width: size, height: size, borderRadius: Math.round(size * 0.24) }, style]}
        resizeMode="cover"
      />
    </View>
  );
}
