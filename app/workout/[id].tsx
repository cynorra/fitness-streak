import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, SafeAreaView, useWindowDimensions, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import YoutubePlayer from 'react-native-youtube-iframe';
import * as Haptics from 'expo-haptics';
import { useTranslation } from '../../lib/i18n/i18n';

export default function WorkoutPlayerScreen() {
  const { id, title } = useLocalSearchParams<{ id: string; title: string }>();
  const router = useRouter();
  const { t, locale } = useTranslation();
  const { width } = useWindowDimensions();
  const VIDEO_HEIGHT = width * (9 / 16);

  const [playing, setPlaying] = useState(false);
  const [isReady, setIsReady] = useState(false);

  const onStateChange = useCallback((state: string) => {
    if (state === 'ended') {
      setPlaying(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, []);

  const handleFinish = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    // In a real app, save the completed streak to DB here
    alert(t('workoutPlayer.done'));
    router.back();
  };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      
      {/* Top Header */}
      <SafeAreaView style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
          <Ionicons name="chevron-down" size={28} color="#1F2A24" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
        <View style={{ width: 44 }} />
      </SafeAreaView>

      {/* Video Player */}
      <View style={[styles.videoContainer, { height: VIDEO_HEIGHT }]}>
        {!isReady && (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#ff3366" />
          </View>
        )}
        {id && (
          <YoutubePlayer
            height={VIDEO_HEIGHT}
            play={playing}
            videoId={id}
            onChangeState={onStateChange}
            onReady={() => setIsReady(true)}
            initialPlayerParams={{
              modestbranding: true,
              rel: false,
              preventFullScreen: false,
            }}
          />
        )}
      </View>

      {/* Details & Action */}
      <View style={styles.detailsContainer}>
        <View style={styles.infoBox}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>
            {t('workoutPlayer.desc')}
          </Text>
        </View>

        <TouchableOpacity 
          style={styles.finishButton} 
          onPress={handleFinish}
          activeOpacity={0.9}
        >
          <Ionicons name="checkmark-circle" size={24} color="#fff" style={{ marginRight: 8 }} />
          <Text style={styles.finishButtonText}>{t('workoutPlayer.finish')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF7F2',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    backgroundColor: '#FAF7F2',
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1ECE3',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#1F2A24',
    fontSize: 16,
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'center',
    paddingHorizontal: 10,
  },
  videoContainer: {
    width: '100%',
    backgroundColor: '#FAF7F2',
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    zIndex: 1,
  },
  detailsContainer: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  infoBox: {
    marginTop: 10,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1F2A24',
    marginBottom: 12,
  },
  description: {
    fontSize: 15,
    color: '#6B7468',
    lineHeight: 22,
  },
  finishButton: {
    backgroundColor: '#2E7D5B', // Premium Green for completion
    flexDirection: 'row',
    width: '100%',
    height: 60,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#2E7D5B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
    marginBottom: 40,
  },
  finishButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 1,
  }
});
