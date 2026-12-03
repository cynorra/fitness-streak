import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, TouchableOpacity, useWindowDimensions, RefreshControl, ActivityIndicator } from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { useTranslation } from '../../lib/i18n/i18n';
import AdMobBanner from '../../components/AdMobBanner';
import PressableScale from '../../components/PressableScale';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import AmbientBackground from '../../components/AmbientBackground';
import FeaturedDietitians from '../../components/FeaturedDietitians';
import { useAuth } from '../../lib/auth';
import { loadDiscover, timeAgo, DiscoverCategory } from '../../lib/discover';

export default function WorkoutsScreen() {
  const { profile } = useAuth();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { t, locale } = useTranslation();
  const insets = useSafeAreaInsets();
  const [categories, setCategories] = useState<DiscoverCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (force = false) => {
    try {
      setCategories(await loadDiscover(force));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Re-check whenever the tab is shown: loadDiscover only hits the network once its cache has expired.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = () => {
    setRefreshing(true);
    load(true);
  };

  const handleVideoPress = (videoId: string, title: string) => {
    Haptics.selectionAsync();
    router.push({
      pathname: '/workout/[id]' as any,
      params: { id: videoId, title }
    });
  };

  return (
    <View style={styles.container}>
      <AmbientBackground />
      <StatusBar style="dark" />
      <View style={[styles.header, { paddingTop: insets.top + 20 }]}>
        <Text style={styles.headerTitle}>{t('workouts.title')}</Text>
        <Text style={styles.headerSubtitle}>{t('workouts.subtitle')}</Text>
      </View>

      <ScrollView
        style={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2E7D5B" />}
      >
        {profile && profile.role !== 'dietitian' && (
          <View style={{ marginTop: 16 }}>
            <FeaturedDietitians userId={profile.id} />
          </View>
        )}
        {loading && <ActivityIndicator color="#2E7D5B" style={{ marginTop: 40 }} />}
        {!loading && categories.every((c) => c.videos.length === 0) && (
          <Text style={{ color: '#6B7468', textAlign: 'center', marginTop: 40, paddingHorizontal: 32 }}>{t('workouts.empty')}</Text>
        )}
        {categories.filter((c) => c.videos.length > 0).map((category, idx) => (
          <View key={category.id} style={styles.categoryContainer}>
            <Text style={styles.categoryTitle}>{t(`workouts.${category.titleKey}`)}</Text>
            
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalScroll}
            >
              {category.videos.map((video, vIdx) => (
                <PressableScale
                  key={video.id}
                  index={vIdx + idx * 2}
                  style={[styles.videoCard, { width: width * 0.7 }]}
                  onPress={() => handleVideoPress(video.id, video.title)}
                >
                  <Image 
                    source={{ uri: video.thumbnail }} 
                    style={styles.thumbnail} 
                  />
                  <LinearGradient colors={['transparent', 'rgba(0,0,0,0.65)']} style={styles.thumbShade} />
                  <View style={styles.playBtn}>
                    <Ionicons name="play" size={22} color="#fff" style={{ marginLeft: 2 }} />
                  </View>
                  <View style={styles.durationBadge}>
                    <Text style={styles.durationText}>{timeAgo(video.publishedAt, locale)}</Text>
                  </View>
                  <View style={styles.cardFooter}>
                    <Text style={styles.videoTitle} numberOfLines={2}>
                      {video.title}
                    </Text>
                  </View>
                </PressableScale>
              ))}
            </ScrollView>
            {idx === 0 && <AdMobBanner style={{ marginTop: 16, width: 'auto', marginHorizontal: 20 }} />}
          </View>
        ))}
        <AdMobBanner style={{ marginHorizontal: 20, width: 'auto' }} />
        <View style={{ height: 100 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF7F2',
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 10,
  },
  headerTitle: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#1F2A24',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: '#6B7468',
  },
  scrollContent: {
    flex: 1,
  },
  categoryContainer: {
    marginTop: 24,
  },
  categoryTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1F2A24',
    marginLeft: 20,
    marginBottom: 16,
  },
  horizontalScroll: {
    paddingLeft: 20,
    paddingRight: 8,
  },
  videoCard: {
    marginRight: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E0D6',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
  thumbnail: {
    width: '100%',
    height: 160,
    backgroundColor: '#F1ECE3',
  },
  thumbShade: { position: 'absolute', top: 70, left: 0, right: 0, height: 90 },
  playBtn: {
    position: 'absolute', top: 58, alignSelf: 'center', left: '50%', marginLeft: -26,
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: 'rgba(46,125,91,0.85)', alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#E6E0D6',
  },
  durationBadge: {
    position: 'absolute',
    bottom: 70,
    right: 12,
    backgroundColor: 'rgba(20,28,24,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  durationText: {
    color: '#1F2A24',
    fontSize: 12,
    fontWeight: '600',
  },
  cardFooter: {
    padding: 16,
    height: 64,
    justifyContent: 'center',
  },
  videoTitle: {
    color: '#1F2A24',
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  }
});
