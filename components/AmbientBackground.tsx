import React from 'react';
import { StyleSheet, View } from 'react-native';

type Props = {
  /** Kept for backwards compatibility; the background is intentionally flat now. */
  primary?: string;
  secondary?: string;
};

/** Plain dark screen background. Place as the first child of a screen. */
export default function AmbientBackground(_props: Props) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF' }]} />;
}
