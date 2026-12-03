import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput } from 'react-native';
import { redeemReferral } from '../lib/referral';
import Animated, { FadeInDown, FadeInUp, SlideInRight } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { track } from '../lib/analytics';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useTranslation } from '../lib/i18n/i18n';
import AppIcon from '../components/AppIcon';
import { Ionicons } from '@expo/vector-icons';
import { recordHealthConsent } from '../lib/consent';
import { deviceTimezone, defaultUnitsForRegion } from '../lib/units';
import * as Localization from 'expo-localization';

const SLIDE_KEYS = [
  { key: 's1', icon: 'flame-outline' },
  { key: 's2', icon: 'trophy-outline' },
  { key: 's3', icon: 'stats-chart-outline' },
];

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [selectedRole, setSelectedRole] = useState<'user' | 'dietitian'>('user');
  const [loading, setLoading] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [consent, setConsent] = useState(false);
  const { session, refreshProfile } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const SLIDES = SLIDE_KEYS.map((k) => ({ icon: k.icon, title: t(`onboarding.${k.key}_title`), description: t(`onboarding.${k.key}_desc`) }));

  const handleNext = () => {
    Haptics.selectionAsync();
    if (step < SLIDES.length) {
      setStep(step + 1);
    }
  };

  const handleFinish = async () => {
    if (!session?.user) return;
    if (!consent) {
      alert(t('platform.consent_required'));
      return;
    }
    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const region = Localization.getLocales?.()[0]?.regionCode ?? null;
      const patch = {
        role: selectedRole,
        onboarding_completed: true,
        timezone: deviceTimezone(),
        country: region,
        units: defaultUnitsForRegion(region),
      };
      let { data, error } = await supabase
        .from('profiles')
        .update(patch)
        .eq('id', session.user.id)
        .select('id');
      if (error) {
        // New columns may not exist yet (migration pending): retry with the original minimal patch.
        const basic = { role: selectedRole, onboarding_completed: true };
        ({ data, error } = await supabase.from('profiles').update(basic).eq('id', session.user.id).select('id'));
      }

      if (error) throw error;

      // Google ile ilk girişte profil satırı yoksa update 0 satır etkiler; oluştur.
      if (!data || data.length === 0) {
        const meta: any = session.user.user_metadata ?? {};
        const base = String(
          meta.username || (session.user.email ?? '').split('@')[0] || 'user'
        ).replace(/[^a-zA-Z0-9_]/g, '');
        const username = `${base.slice(0, 11) || 'user'}_${session.user.id.slice(0, 6)}`;
        const { error: insertError } = await supabase.from('profiles').insert({
          id: session.user.id,
          username,
          display_name: meta.full_name || meta.name || meta.display_name || base || 'New User',
          avatar_url: meta.avatar_url || meta.picture || null,
          ...patch,
        });
        if (insertError) throw insertError;
      }

      // Optional invite code: never blocks onboarding, a bad code is simply ignored.
      if (inviteCode.trim()) {
        redeemReferral(inviteCode).catch(() => {});
      }

      // Explicit, versioned, revocable health-data consent (user_consents). Failure never blocks sign-up.
      recordHealthConsent(session.user.id).catch(() => {});

      await refreshProfile();
      track.onboardingCompleted();
      router.replace('/(tabs)');
      // Dietitians stay hidden from the directory until verified: send them straight to the verification form.
      if (selectedRole === 'dietitian') router.push('/dietitian/verification' as any);
    } catch (err: any) {
      console.error('Onboarding update error:', err);
      alert(`${t('onboarding.error')}: ${err?.message ?? t('onboarding.unknown_error')}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {step < SLIDES.length ? (
        <Animated.View key={step} entering={SlideInRight.duration(400)} style={styles.slide}>
          <AppIcon name={SLIDES[step].icon as any} size={96} style={{ marginBottom: 28 }} />
          <Animated.Text entering={FadeInDown.delay(200)} style={styles.title}>
            {SLIDES[step].title}
          </Animated.Text>
          <Animated.Text entering={FadeInUp.delay(300)} style={styles.description}>
            {SLIDES[step].description}
          </Animated.Text>

          <TouchableOpacity style={[styles.button, { bottom: insets.bottom + 48 }]} onPress={handleNext}>
            <Text style={styles.buttonText}>{t('onboarding.next')}</Text>
          </TouchableOpacity>
        </Animated.View>
      ) : (
        <ScrollView contentContainerStyle={[styles.slide, { paddingBottom: insets.bottom + 120, justifyContent: 'flex-start', paddingTop: 48 }]} showsVerticalScrollIndicator={false}>
          <Text style={styles.title}>{t('onboarding.who_title')}</Text>
          <Text style={styles.description}>
            {t('onboarding.who_desc')}
          </Text>

          <View style={styles.roleContainer}>
            <TouchableOpacity
              style={[styles.roleCard, selectedRole === 'user' && styles.roleCardActive]}
              onPress={() => setSelectedRole('user')}
            >
              <AppIcon name="fitness-outline" size={52} />
              <View style={{ flex: 1 }}>
                <Text style={styles.roleTitle}>{t('onboarding.role_user')}</Text>
                <Text style={styles.roleDesc}>{t('onboarding.role_user_desc')}</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.roleCard, selectedRole === 'dietitian' && styles.roleCardActive]}
              onPress={() => setSelectedRole('dietitian')}
            >
              <AppIcon name="medkit-outline" size={52} />
              <View style={{ flex: 1 }}>
                <Text style={styles.roleTitle}>{t('onboarding.role_dietitian')}</Text>
                <Text style={styles.roleDesc}>{t('onboarding.role_dietitian_desc')}</Text>
              </View>
            </TouchableOpacity>
          </View>

          <TextInput
            style={styles.inviteInput}
            value={inviteCode}
            onChangeText={(v) => setInviteCode(v.toUpperCase())}
            placeholder={t('referral.enter_ph')}
            placeholderTextColor="#9AA195"
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={12}
          />

          <TouchableOpacity style={styles.consentRow} onPress={() => setConsent(!consent)} activeOpacity={0.7}>
            <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={24} color={consent ? '#2E7D5B' : '#6B7468'} />
            <Text style={styles.consentText}>{t('platform.consent_check')}</Text>
          </TouchableOpacity>
          <Text style={styles.consentBody}>{t('platform.consent_body')}</Text>
          <Text style={styles.consentBody}>{t('platform.disclaimer')}</Text>

          <TouchableOpacity style={[styles.button, { bottom: insets.bottom + 48 }, loading && styles.buttonDisabled]} onPress={handleFinish} disabled={loading}>
            <Text style={styles.buttonText}>{loading ? t('onboarding.waiting') : t('onboarding.start')}</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16, width: '100%' },
  consentBox: { color: '#2E7D5B', fontSize: 24 },
  consentText: { color: '#1F2A24', fontSize: 13, fontWeight: '700', flex: 1 },
  consentBody: { color: '#6B7468', fontSize: 11, marginTop: 6, width: '100%' },
  inviteInput: {
    marginTop: 20,
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E6E0D6',
    borderRadius: 12,
    padding: 14,
    color: '#1F2A24',
    textAlign: 'center',
    letterSpacing: 2,
    fontWeight: '800',
  },
  container: {
    flex: 1,
    backgroundColor: '#FAF7F2',
    justifyContent: 'center',
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  icon: {
    fontSize: 80,
    marginBottom: 24,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#1F2A24',
    textAlign: 'center',
    marginBottom: 16,
    letterSpacing: -1,
  },
  description: {
    fontSize: 16,
    color: '#6B7468',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 28,
  },
  button: {
    backgroundColor: '#2E7D5B',
    paddingVertical: 18,
    paddingHorizontal: 48,
    borderRadius: 16,
    width: '100%',
    alignItems: 'center',
    position: 'absolute',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '700',
  },
  roleContainer: {
    width: '100%',
    gap: 16,
    marginBottom: 48,
  },
  roleCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E6E0D6',
    padding: 16,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  roleCardActive: {
    borderColor: '#2E7D5B',
    backgroundColor: '#E5F1EA',
  },
  roleIcon: {
    fontSize: 40,
    marginBottom: 12,
  },
  roleTitle: {
    color: '#1F2A24',
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 2,
  },
  roleDesc: {
    color: '#6B7468',
    fontSize: 13.5,
    lineHeight: 19,
  },
});
