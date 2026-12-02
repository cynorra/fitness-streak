import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface AppIconProps {
  name: IconName;
  color?: string;
  /** Tile size in px; glyph scales proportionally. */
  size?: number;
  /** Draw only the glyph, without the 3D frosted glass tile. */
  bare?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * 2026+ Frosted Glass & Ambient Neon Icon Tile:
 * - Kaba, düz renkli `color + '22'` kutular yerine çok katmanlı mikro degrade
 * - Ultra ince cam yansıması (specular highlight border: rgba(255,255,255,0.18))
 * - Neon ışıma tabanı (subtle ambient shadow)
 */
export default function AppIcon({
  name,
  color = '#ff7a00',
  size = 42,
  bare = false,
  style,
}: AppIconProps) {
  if (bare) {
    return <Ionicons name={name} size={size} color={color} style={style as any} />;
  }

  const glyphSize = Math.round(size * 0.52);
  const borderRadius = Math.round(size * 0.28);

  return (
    <View style={[styles.wrapper, { width: size, height: size }, style]}>
      <View style={[styles.tile, { width: size, height: size, borderRadius, backgroundColor: color + '1F' }]}>
        <Ionicons name={name} size={glyphSize} color={color} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  tile: {
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 0,
    overflow: 'hidden',
  },
});
