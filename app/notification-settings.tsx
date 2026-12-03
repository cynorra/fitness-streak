import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  Switch,
  Alert,
  ActivityIndicator,
  Linking,
  AppState,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlassCard from '../components/GlassCard';
import {
  getNotificationSettings,
  saveNotificationSettings,
  syncNotificationSchedules,
  sendInstantTestNotification,
  NotificationSettings,
} from '../lib/notifications';
import { useTranslation } from '../lib/i18n/i18n';
import { useAuth } from '../lib/auth';
import AmbientBackground from '../components/AmbientBackground';

const TIME_OPTIONS = [
  { label: '18:00', hour: 18, minute: 0 },
  { label: '19:00', hour: 19, minute: 0 },
  { label: '20:00', hour: 20, minute: 0 },
  { label: '21:00', hour: 21, minute: 0 },
  { label: '22:00', hour: 22, minute: 0 },
];

const WORKOUT_TIME_OPTIONS = [
  { label: '06:00', hour: 6, minute: 0 },
  { label: '07:30', hour: 7, minute: 30 },
  { label: '12:00', hour: 12, minute: 0 },
  { label: '17:00', hour: 17, minute: 0 },
  { label: '18:00', hour: 18, minute: 0 },
  { label: '19:00', hour: 19, minute: 0 },
  { label: '20:00', hour: 20, minute: 0 },
];

export default function NotificationSettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t, locale } = useTranslation();
  const { profile } = useAuth();
  const [loading, setLoading] = useState<boolean>(true);
  const [testing, setTesting] = useState<boolean>(false);
  const [settings, setSettings] = useState<NotificationSettings>({
    streakEnabled: true,
    streakHour: 20,
    streakMinute: 0,
    waterEnabled: true,
    motivationEnabled: true,
    dietitianEnabled: true,
    workoutNutritionEnabled: false,
    workoutHour: 18,
    workoutMinute: 0,
  });

  const [permGranted, setPermGranted] = useState<boolean>(true);

  // Re-check the OS permission on open and whenever the user returns from system settings.
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const perm: any = await Notifications.getPermissionsAsync().catch(() => null);
      if (!alive || !perm) return;
      const granted = !!perm.granted || perm.status === 'granted';
      setPermGranted((prev) => {
        if (!prev && granted) syncNotificationSchedules().catch(() => {});
        return granted;
      });
    };
    check();
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') check();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    const stored = await getNotificationSettings();
    setSettings(stored);
    setLoading(false);
  };

  const updateSetting = async (updated: Partial<NotificationSettings>) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newSettings = { ...settings, ...updated };
    setSettings(newSettings);
    await saveNotificationSettings(newSettings);
  };

  const handleSendTest = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setTesting(true);
    const success = await sendInstantTestNotification();
    setTesting(false);
    if (success) {
      Alert.alert(
        t('notifSettings.test_set'),
        t('notifSettings.test_set_msg')
      );
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.loadingCenter]}>
        <AmbientBackground />
        <ActivityIndicator size="large" color="#2E7D5B" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AmbientBackground />
      <LinearGradient
        colors={['#064e3b20', '#FAF7F2', '#FAF7F2']}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 10 }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            router.back();
          }}
        >
          <Ionicons name="arrow-back" size={24} color="#1F2A24" />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>{t('notifSettings.title')}</Text>
          <Text style={styles.headerSubtitle}>{t('notifSettings.subtitle')}</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 40 }]}
      >
        {!permGranted && (
          <GlassCard style={styles.permCard}>
            <Ionicons name="notifications-off" size={26} color="#B45309" />
            <View style={{ flex: 1 }}>
              <Text style={styles.permTitle}>{t('notifSettings.perm_off_title')}</Text>
              <Text style={styles.permMsg}>{t('notifSettings.perm_off_msg')}</Text>
            </View>
            <TouchableOpacity style={styles.permBtn} onPress={() => Linking.openSettings().catch(() => {})}>
              <Text style={styles.permBtnText}>{t('notifSettings.perm_open')}</Text>
            </TouchableOpacity>
          </GlassCard>
        )}

        {/* Instant Test Banner Card */}
        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <GlassCard style={styles.testCard}>
            <View style={styles.testIconContainer}>
              <Text style={{ fontSize: 28 }}>⚡</Text>
            </View>
            <Text style={styles.testTitle}>{t('notifSettings.test_title')}</Text>
            <Text style={styles.testDesc}>
              {t('notifSettings.test_desc')}
            </Text>
            <TouchableOpacity
              style={[styles.testBtn, testing && { opacity: 0.6 }]}
              onPress={handleSendTest}
              disabled={testing}
            >
              <LinearGradient
                colors={['#2E7D5B', '#059669']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.testBtnGradient}
              >
                <Ionicons name="notifications" size={18} color="#fff" />
                <Text style={styles.testBtnText}>
                  {testing ? t('notifSettings.preparing') : t('notifSettings.send_test')}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </GlassCard>
        </Animated.View>

        {/* 1. Daily Streak & Workout Reminder */}
        <Animated.View entering={FadeInDown.delay(200).duration(400)}>
          <View style={styles.sectionHeader}>
            <Ionicons name="flame" size={18} color="#f59e0b" />
            <Text style={styles.sectionTitle}>{t('notifSettings.streak_sec')}</Text>
          </View>
          <GlassCard style={styles.settingCard}>
            <View style={styles.row}>
              <View style={styles.rowTextCol}>
                <Text style={styles.settingLabel}>{t('notifSettings.streak_label')}</Text>
                <Text style={styles.settingSub}>
                  {t('notifSettings.streak_sub')}
                </Text>
              </View>
              <Switch
                value={settings.streakEnabled}
                onValueChange={(val) => updateSetting({ streakEnabled: val })}
                trackColor={{ false: '#333', true: '#2E7D5B' }}
                thumbColor="#fff"
              />
            </View>

            {settings.streakEnabled && (
              <View style={styles.timePickerContainer}>
                <Text style={styles.timePickerLabel}>{t('notifSettings.pick_time')}</Text>
                <View style={styles.timeChipsRow}>
                  {TIME_OPTIONS.map((opt) => {
                    const isSelected =
                      settings.streakHour === opt.hour && settings.streakMinute === opt.minute;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        style={[styles.timeChip, isSelected && styles.timeChipSelected]}
                        onPress={() =>
                          updateSetting({ streakHour: opt.hour, streakMinute: opt.minute })
                        }
                      >
                        <Text
                          style={[styles.timeChipText, isSelected && styles.timeChipTextSelected]}
                        >
                          {opt.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </GlassCard>
        </Animated.View>

        {/* 2. Water Hydration Reminders */}
        <Animated.View entering={FadeInDown.delay(300).duration(400)}>
          <View style={styles.sectionHeader}>
            <Ionicons name="water" size={18} color="#3b82f6" />
            <Text style={styles.sectionTitle}>{t('notifSettings.water_sec')}</Text>
          </View>
          <GlassCard style={styles.settingCard}>
            <View style={styles.row}>
              <View style={styles.rowTextCol}>
                <Text style={styles.settingLabel}>{t('notifSettings.water_label')}</Text>
                <Text style={styles.settingSub}>
                  {t('notifSettings.water_sub')}
                </Text>
              </View>
              <Switch
                value={settings.waterEnabled}
                onValueChange={(val) => updateSetting({ waterEnabled: val })}
                trackColor={{ false: '#333', true: '#3b82f6' }}
                thumbColor="#fff"
              />
            </View>
          </GlassCard>
        </Animated.View>

        {/* 3. Daily Motivation Push */}
        <Animated.View entering={FadeInDown.delay(400).duration(400)}>
          <View style={styles.sectionHeader}>
            <Ionicons name="flash" size={18} color="#ec4899" />
            <Text style={styles.sectionTitle}>{t('notifSettings.mot_sec')}</Text>
          </View>
          <GlassCard style={styles.settingCard}>
            <View style={styles.row}>
              <View style={styles.rowTextCol}>
                <Text style={styles.settingLabel}>{t('notifSettings.mot_label')}</Text>
                <Text style={styles.settingSub}>
                  {t('notifSettings.mot_sub')}
                </Text>
              </View>
              <Switch
                value={settings.motivationEnabled}
                onValueChange={(val) => updateSetting({ motivationEnabled: val })}
                trackColor={{ false: '#333', true: '#ec4899' }}
                thumbColor="#fff"
              />
            </View>
          </GlassCard>
        </Animated.View>

        {/* 3b. Pre/post-workout nutrition timer */}
        <Animated.View entering={FadeInDown.delay(420).duration(400)}>
          <View style={styles.sectionHeader}>
            <Ionicons name="barbell" size={18} color="#f97316" />
            <Text style={styles.sectionTitle}>{t('notifSettings.wo_sec')}</Text>
          </View>
          <GlassCard style={styles.settingCard}>
            <View style={styles.row}>
              <View style={styles.rowTextCol}>
                <Text style={styles.settingLabel}>{t('notifSettings.wo_label')}</Text>
                <Text style={styles.settingSub}>{t('notifSettings.wo_sub')}</Text>
              </View>
              <Switch
                value={settings.workoutNutritionEnabled}
                onValueChange={(val) => updateSetting({ workoutNutritionEnabled: val })}
                trackColor={{ false: '#333', true: '#f97316' }}
                thumbColor="#fff"
              />
            </View>

            {settings.workoutNutritionEnabled && (
              <View style={styles.timePickerContainer}>
                <Text style={styles.timePickerLabel}>{t('notifSettings.wo_pick')}</Text>
                <View style={styles.timeChipsRow}>
                  {WORKOUT_TIME_OPTIONS.map((opt) => {
                    const isSelected = settings.workoutHour === opt.hour && settings.workoutMinute === opt.minute;
                    return (
                      <TouchableOpacity
                        key={opt.label}
                        style={[styles.timeChip, isSelected && styles.timeChipSelected]}
                        onPress={() => updateSetting({ workoutHour: opt.hour, workoutMinute: opt.minute })}
                      >
                        <Text style={[styles.timeChipText, isSelected && styles.timeChipTextSelected]}>{opt.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}
          </GlassCard>
        </Animated.View>

        {/* 4. Dietitian reminders (dietitian accounts only) */}
        {profile?.role === 'dietitian' && (
          <Animated.View entering={FadeInDown.delay(450).duration(400)}>
            <View style={styles.sectionHeader}>
              <Ionicons name="medkit" size={18} color="#8b5cf6" />
              <Text style={styles.sectionTitle}>{t('notifSettings.diet_sec')}</Text>
            </View>
            <GlassCard style={styles.settingCard}>
              <View style={styles.row}>
                <View style={styles.rowTextCol}>
                  <Text style={styles.settingLabel}>{t('notifSettings.diet_label')}</Text>
                  <Text style={styles.settingSub}>{t('notifSettings.diet_sub')}</Text>
                </View>
                <Switch
                  value={settings.dietitianEnabled}
                  onValueChange={(val) => updateSetting({ dietitianEnabled: val })}
                  trackColor={{ false: '#333', true: '#8b5cf6' }}
                  thumbColor="#fff"
                />
              </View>
            </GlassCard>
          </Animated.View>
        )}

        {/* How it works info card */}
        <Animated.View entering={FadeInUp.delay(500).duration(400)}>
          <View style={styles.infoBox}>
            <Ionicons name="information-circle-outline" size={20} color="#6B7468" />
            <Text style={styles.infoText}>
              {t('notifSettings.info')}
            </Text>
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAF7F2' },
  loadingCenter: { justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E6E0D6',
    gap: 16,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: { color: '#1F2A24', fontSize: 16, fontWeight: '900', letterSpacing: 1.5 },
  headerSubtitle: { color: '#6B7468', fontSize: 12, marginTop: 2 },
  content: { padding: 20 },

  permCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#F59E0B66',
    backgroundColor: '#FEF3C7',
  },
  permTitle: { fontSize: 14, fontWeight: '700', color: '#92400E' },
  permMsg: { fontSize: 12, color: '#92400E', marginTop: 2 },
  permBtn: { backgroundColor: '#2E7D5B', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  permBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  testCard: {
    padding: 20,
    borderRadius: 20,
    marginBottom: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#10b98140',
  },
  testIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#10b98120',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  testTitle: { color: '#1F2A24', fontSize: 16, fontWeight: '900', marginBottom: 6 },
  testDesc: { color: '#6B7468', fontSize: 12, textAlign: 'center', lineHeight: 18, marginBottom: 16 },
  testBtn: { width: '100%', borderRadius: 14, overflow: 'hidden' },
  testBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  testBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    marginBottom: 10,
  },
  sectionTitle: { color: '#6B7468', fontSize: 11, fontWeight: '900', letterSpacing: 1.5 },

  settingCard: {
    padding: 16,
    borderRadius: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#E6E0D6',
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  rowTextCol: { flex: 1 },
  settingLabel: { color: '#1F2A24', fontSize: 15, fontWeight: '800' },
  settingSub: { color: '#6B7468', fontSize: 12, marginTop: 4, lineHeight: 16 },

  timePickerContainer: {
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E6E0D6',
  },
  timePickerLabel: { color: '#6B7468', fontSize: 10, fontWeight: '900', letterSpacing: 1, marginBottom: 10 },
  timeChipsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  timeChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E0D6',
  },
  timeChipSelected: {
    backgroundColor: '#2E7D5B',
    borderColor: '#2E7D5B',
  },
  timeChipText: { color: '#6B7468', fontSize: 13, fontWeight: '800' },
  timeChipTextSelected: { color: '#fff' },

  infoBox: {
    flexDirection: 'row',
    gap: 10,
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6E0D6',
    marginTop: 8,
  },
  infoText: { flex: 1, color: '#6B7468', fontSize: 12, lineHeight: 18 },
});
